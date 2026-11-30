import { toAdminServiceCity, toAdminServiceCityList } from '../mappers';

describe('admin service cities', () => {
  it('maps city payloads for admin UI', () => {
    const city = toAdminServiceCity({
      id: 'a1111111-1111-4111-8111-111111111111',
      slug: 'chennai',
      label: 'Chennai',
      hint: 'Adyar',
      tier: 'tier2',
      keywords: ['chennai', 'Adyar'],
      min_lat: 12.9,
      max_lat: 13.2,
      min_lng: 80.1,
      max_lng: 80.3,
      sort_order: 2,
      is_active: true,
    });
    expect(city).toMatchObject({
      slug: 'chennai',
      label: 'Chennai',
      tier: 'tier2',
      keywords: ['chennai', 'adyar'],
      isActive: true,
    });

    const list = toAdminServiceCityList({
      items: [
        {
          id: 'a1111111-1111-4111-8111-111111111111',
          slug: 'mumbai',
          label: 'Mumbai',
          hint: 'Kandivali',
          tier: 'tier1',
          keywords: ['mumbai'],
          sort_order: 0,
          is_active: true,
        },
      ],
    });
    expect(list).toHaveLength(1);
    expect(list[0]?.slug).toBe('mumbai');
  });
});
