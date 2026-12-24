import { type StationsRepository } from './stations.repository';
import { StationsService } from './stations.service';

describe('StationsService', () => {
  const repo = {
    search: jest.fn(),
    findConnectors: jest.fn().mockResolvedValue([]),
    findRecords: jest.fn(),
  };
  const service = new StationsService(repo as unknown as StationsRepository);
  const rec = (id: string) => ({
    id,
    vendorId: 'v',
    vendorName: 'V',
    name: id,
    description: null,
    addressLine1: 'x',
    addressLine2: null,
    city: 'c',
    state: 's',
    postalCode: '1',
    country: 'IN',
    lat: 0,
    lng: 0,
    timeZone: 'UTC',
    openingHours: { twentyFourSeven: true },
    amenities: [],
    accessType: 'PUBLIC',
    parkingFee: false,
    parkingNotes: null,
    phone: null,
    photos: [],
    ratingAvg: 0,
    ratingCount: 0,
    isPublished: true,
    isVerified: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    distanceKm: 1,
    isOpenNow: true,
  });

  beforeEach(() => jest.clearAllMocks());

  it('passes normalised parameters to the repository and computes hasMore', async () => {
    repo.search.mockResolvedValue({ rows: [rec('a'), rec('b')], total: 5 });
    const res = await service.search({
      center: { lat: 1, lng: 2 },
      page: 2,
      pageSize: 2,
      connectorTypes: ['CCS2', 'CCS2'],
    });
    expect(repo.search).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, pageSize: 2, connectorTypes: ['CCS2'], sort: 'DISTANCE', radiusKm: 25 }),
    );
    expect(res).toMatchObject({ page: 2, pageSize: 2, total: 5, hasMore: true });
    expect(res.items.map((s) => s.id)).toEqual(['a', 'b']);
  });

  it('reports hasMore=false on the last page', async () => {
    repo.search.mockResolvedValue({ rows: [rec('e')], total: 5 });
    expect((await service.search({ center: { lat: 1, lng: 2 }, page: 3, pageSize: 2 })).hasMore).toBe(false);
  });

  it('throws NOT_FOUND for stations that are not publicly visible', async () => {
    repo.findRecords.mockResolvedValue([]);
    await expect(service.getPublic('x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps favourites in requested order and skips hidden stations', async () => {
    repo.findRecords.mockResolvedValue([rec('b'), rec('a')]);
    const res = await service.getManyPublic(['a', 'gone', 'b']);
    expect(res.map((s) => s.id)).toEqual(['a', 'b']);
  });
});
