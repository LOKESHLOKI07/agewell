import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';

const MAX_PROOF_CHARS = 1_800_000;

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOCUMENT_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export type ProofKind = 'image' | 'pdf' | 'document';

export type ProofMeta = {
  kind: ProofKind;
  mime: string;
  label: string;
};

function normalizeMime(raw: string | null | undefined): string {
  const mime = (raw ?? '').toLowerCase().split(';')[0].trim();
  if (mime === 'image/jpg') {
    return 'image/jpeg';
  }
  return mime;
}

function mimeFromName(name: string | null | undefined): string {
  const lower = (name ?? '').toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  if (lower.endsWith('.png')) {
    return 'image/png';
  }
  if (lower.endsWith('.webp')) {
    return 'image/webp';
  }
  if (lower.endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (lower.endsWith('.doc')) {
    return 'application/msword';
  }
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return '';
}

function labelForMime(mime: string): string {
  if (IMAGE_MIMES.has(mime)) {
    return 'Photo';
  }
  if (mime === 'application/pdf') {
    return 'PDF report';
  }
  if (DOCUMENT_MIMES.has(mime)) {
    return 'Word report';
  }
  return 'File';
}

function kindForMime(mime: string): ProofKind {
  if (IMAGE_MIMES.has(mime)) {
    return 'image';
  }
  if (mime === 'application/pdf') {
    return 'pdf';
  }
  return 'document';
}

export function describeProofAttachment(value: string | null | undefined): ProofMeta | null {
  if (!value?.trim()) {
    return null;
  }
  const match = /^data:([^;,]+)/i.exec(value.trim());
  const mime = normalizeMime(match?.[1] ?? 'image/jpeg');
  if (![...IMAGE_MIMES, ...DOCUMENT_MIMES].includes(mime) && !value.startsWith('data:image/')) {
    return { kind: 'document', mime, label: 'Attached file' };
  }
  return { kind: kindForMime(mime), mime, label: labelForMime(mime) };
}

function toDataUrl(base64: string, mime: string): string {
  const dataUrl = `data:${mime};base64,${base64}`;
  if (dataUrl.length > MAX_PROOF_CHARS) {
    throw new Error('That file is too large. Choose a smaller photo, PDF, or Word document.');
  }
  return dataUrl;
}

async function readUriAsBase64(uri: string): Promise<string> {
  if (uri.startsWith('data:')) {
    const comma = uri.indexOf(',');
    if (comma < 0) {
      throw new Error('Unable to read that file. Please try another.');
    }
    return uri.slice(comma + 1);
  }
  if (typeof FileReader !== 'undefined' && (uri.startsWith('blob:') || uri.startsWith('http'))) {
    const response = await fetch(uri);
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Unable to read that file. Please try another.'));
      reader.readAsDataURL(blob);
    });
    const comma = dataUrl.indexOf(',');
    return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  }
  const encoded = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  if (!encoded) {
    throw new Error('Unable to read that file. Please try another.');
  }
  return encoded;
}

function assertMime(mime: string, allowed: Set<string>): string {
  if (!allowed.has(mime)) {
    throw new Error('Use a JPEG, PNG, WebP, PDF, or Word (.doc / .docx) file.');
  }
  return mime;
}

export async function pickProofPhoto(source: 'library' | 'camera'): Promise<string | null> {
  if (Platform.OS !== 'web') {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Camera access is needed to take a proof photo.');
      }
    } else {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Photo library access is needed to attach a proof photo.');
      }
    }
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: Platform.OS !== 'web',
    aspect: [4, 3],
    quality: 0.7,
    base64: true,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) {
    return null;
  }
  const asset = result.assets[0];
  const mime = assertMime(
    normalizeMime(asset.mimeType) || mimeFromName(asset.fileName ?? asset.uri) || 'image/jpeg',
    IMAGE_MIMES,
  );
  const base64 =
    ('base64' in asset && typeof asset.base64 === 'string' && asset.base64) || (await readUriAsBase64(asset.uri));
  if (!base64) {
    throw new Error('Unable to read that photo. Please try another image.');
  }
  return toDataUrl(base64, mime);
}

export async function pickProofDocument(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    copyToCacheDirectory: true,
    multiple: false,
    base64: true,
  });
  if (result.canceled || !result.assets?.[0]) {
    return null;
  }
  const asset = result.assets[0];
  const mime = assertMime(
    normalizeMime(asset.mimeType) || mimeFromName(asset.name),
    DOCUMENT_MIMES,
  );
  const base64 =
    ('base64' in asset && typeof asset.base64 === 'string' && asset.base64) || (await readUriAsBase64(asset.uri));
  if (!base64) {
    throw new Error('Unable to read that file. Please try another PDF or Word document.');
  }
  return toDataUrl(base64, mime);
}

export async function openProofAttachment(value: string): Promise<void> {
  if (typeof window !== 'undefined' && Platform.OS === 'web') {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(value.trim());
    if (!match) {
      window.open(value, '_blank');
      return;
    }
    const mime = normalizeMime(match[1]);
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    window.open(url, '_blank');
    return;
  }
  const { Linking } = await import('react-native');
  await Linking.openURL(value);
}
