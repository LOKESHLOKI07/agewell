import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { describeProofAttachment, pickProofDocument, pickProofPhoto } from '../proofPhoto';

const mockedPicker = ImagePicker as jest.Mocked<typeof ImagePicker>;
const mockedDocs = DocumentPicker as jest.Mocked<typeof DocumentPicker>;

describe('proof attachments', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedPicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as never);
    mockedPicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true } as never);
  });

  it('describes photos, PDFs, and Word files', () => {
    expect(describeProofAttachment('data:image/jpeg;base64,abc')?.kind).toBe('image');
    expect(describeProofAttachment('data:application/pdf;base64,abc')?.label).toBe('PDF report');
    expect(
      describeProofAttachment(
        'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,abc',
      )?.label,
    ).toBe('Word report');
  });

  it('returns a data URL from the gallery on web without waiting on permissions', async () => {
    mockedPicker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'blob:photo', base64: 'abcd', mimeType: 'image/jpeg' }],
    } as never);

    await expect(pickProofPhoto('library')).resolves.toBe('data:image/jpeg;base64,abcd');
    expect(mockedPicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('attaches a PDF report', async () => {
    mockedDocs.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///report.pdf', name: 'report.pdf', mimeType: 'application/pdf', base64: 'JVBERi0' }],
    } as never);

    await expect(pickProofDocument()).resolves.toBe('data:application/pdf;base64,JVBERi0');
  });
});
