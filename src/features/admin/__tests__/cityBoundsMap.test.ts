import { CITY_BOUNDS_MAP_HTML } from '../cityBoundsMapHtml';

describe('city bounds map html', () => {
  it('exposes setCityBounds, place search helper, and posts bounds payloads', () => {
    expect(CITY_BOUNDS_MAP_HTML).toContain('window.setCityBounds');
    expect(CITY_BOUNDS_MAP_HTML).toContain('window.placeCityAround');
    expect(CITY_BOUNDS_MAP_HTML).toContain("type: 'bounds'");
    expect(CITY_BOUNDS_MAP_HTML).toContain('SW');
    expect(CITY_BOUNDS_MAP_HTML).toContain('NE');
  });
});

