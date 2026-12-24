import { images, resolvePhoto, stationPhotoRefs, stationPhotos } from './images';

describe('assets/images', () => {
  it('bundles 12 station photos addressable as bundle://station-NN', () => {
    expect(Object.keys(stationPhotos)).toHaveLength(12);
    expect(stationPhotoRefs[0]).toBe('bundle://station-01');
    expect(stationPhotoRefs[11]).toBe('bundle://station-12');
  });

  it('resolves bundled refs to the required asset', () => {
    expect(resolvePhoto('bundle://station-07')).toBe(stationPhotos['station-07']);
  });

  it('passes remote and local URIs through as { uri }', () => {
    expect(resolvePhoto('https://cdn.example.com/a.jpg')).toEqual({ uri: 'https://cdn.example.com/a.jpg' });
    expect(resolvePhoto('file:///data/user/0/photo.jpg')).toEqual({ uri: 'file:///data/user/0/photo.jpg' });
    expect(resolvePhoto('content://media/external/images/1')).toEqual({ uri: 'content://media/external/images/1' });
  });

  it('falls back to station-01 for unknown or empty refs', () => {
    expect(resolvePhoto('bundle://station-99')).toBe(stationPhotos['station-01']);
    expect(resolvePhoto('not-a-uri')).toBe(stationPhotos['station-01']);
    expect(resolvePhoto('')).toBe(stationPhotos['station-01']);
  });

  it('exposes three onboarding slides and all empty states', () => {
    expect(images.onboarding).toHaveLength(3);
    expect(Object.keys(images.empty).sort()).toEqual(
      ['error', 'favorites', 'noConnection', 'search', 'vendorEmptyStations', 'vendorPending'].sort(),
    );
    expect(images.markers.station).toBeDefined();
    expect(images.markers.cluster).toBeDefined();
  });
});
