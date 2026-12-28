import type {
  ApiKey,
  ChangeCommissionPlanRequest,
  ChargingSession,
  CommissionPlan,
  PayoutAccount,
  PayoutAccountInput,
  ServiceReview,
  ServiceReviewInput,
  CreateBookingRequest,
  Payout,
  PartnerService,
  PlatformRevenue,
  ServiceBooking,
  ServiceInput,
  ServiceSearchQuery,
  StartSessionRequest,
  TopUpRequest,
  TopUpResult,
  UpdateBookingStatusRequest,
  UpdateVendorCommissionRequest,
  VendorEarnings,
  Wallet,
  WalletTransaction,
  AuthSession,
  AuthTokens,
  Connector,
  ConnectorStatus,
  CreateApiKeyRequest,
  CreatedApiKey,
  CreateIssueRequest,
  CreateReviewRequest,
  GeoPoint,
  IssueReport,
  IssueStatus,
  LoginRequest,
  Paginated,
  RegisterDriverRequest,
  RegisterVendorRequest,
  Review,
  Station,
  StationInput,
  StationSearchQuery,
  StationSearchResult,
  UpdateProfileRequest,
  User,
  UUID,
  Vehicle,
  VehicleInput,
  Vendor,
  VendorDashboard,
  VendorStatus,
} from '@echargex/shared';

/** Editable vendor (business) profile fields. */
export type VendorProfileUpdate = Partial<
  Pick<Vendor, 'name' | 'legalName' | 'taxId' | 'website' | 'supportEmail' | 'supportPhone' | 'brandColor' | 'logoUrl' | 'address' | 'categories'>
>;

export interface AdminStats {
  vendors: Record<VendorStatus, number>;
  stations: number;
  publishedStations: number;
  connectors: number;
  drivers: number;
  openIssues: number;
}

/**
 * The single client-side contract for talking to the eChargeX backend.
 * Implemented by:
 *   - src/api/mock  → on-device demo backend (default, used by the preview APK)
 *   - src/api/http  → REST client for apps/api (/v1)
 * Screens never use this directly — use the TanStack Query hooks in src/api/hooks.
 * All methods reject with `ApiError` (src/api/errors.ts) on failure.
 */
export interface EChargeXApi {
  readonly mode: 'mock' | 'http';

  auth: {
    login(req: LoginRequest): Promise<AuthSession>;
    registerDriver(req: RegisterDriverRequest): Promise<AuthSession>;
    registerVendor(req: RegisterVendorRequest): Promise<AuthSession & { vendor: Vendor }>;
    refresh(refreshToken: string): Promise<AuthTokens>;
    logout(): Promise<void>;
    me(): Promise<User>;
    requestPasswordReset(email: string): Promise<void>;
  };

  stations: {
    search(query: StationSearchQuery): Promise<Paginated<StationSearchResult>>;
    /** `from` is used to compute distanceKm; when omitted distanceKm is 0. */
    get(id: UUID, from?: GeoPoint): Promise<StationSearchResult>;
    reviews(id: UUID, page?: number): Promise<Paginated<Review>>;
    addReview(id: UUID, req: CreateReviewRequest): Promise<Review>;
    reportIssue(id: UUID, req: CreateIssueRequest): Promise<IssueReport>;
  };

  vendors: {
    list(): Promise<Vendor[]>;
    get(id: UUID): Promise<Vendor>;
  };

  /** Super app: public partner marketplace and commission plans. */
  marketplace: {
    commissionPlans(): Promise<CommissionPlan[]>;
    searchServices(query: ServiceSearchQuery): Promise<Paginated<PartnerService>>;
    getService(id: UUID): Promise<PartnerService>;
    /** Published reviews of a service, newest first. */
    serviceReviews(serviceId: UUID, page?: number): Promise<Paginated<ServiceReview>>;
  };

  /** Super app: driver wallet, charging sessions and service bookings (signed-in users). */
  wallet: {
    get(): Promise<Wallet>;
    transactions(page?: number): Promise<Paginated<WalletTransaction>>;
    topUp(req: TopUpRequest): Promise<TopUpResult>;
  };

  sessions: {
    start(req: StartSessionRequest): Promise<ChargingSession>;
    list(page?: number): Promise<Paginated<ChargingSession>>;
    active(): Promise<ChargingSession | null>;
    get(id: UUID): Promise<ChargingSession>;
    /** RESERVED -> CHARGING */
    begin(id: UUID): Promise<ChargingSession>;
    stop(id: UUID): Promise<ChargingSession>;
    cancel(id: UUID): Promise<ChargingSession>;
  };

  bookings: {
    create(req: CreateBookingRequest): Promise<ServiceBooking>;
    list(page?: number): Promise<Paginated<ServiceBooking>>;
    get(id: UUID): Promise<ServiceBooking>;
    cancel(id: UUID): Promise<ServiceBooking>;
    /** Rate a COMPLETED booking (once). Updates the service's rating. */
    review(id: UUID, input: ServiceReviewInput): Promise<ServiceBooking>;
  };

  me: {
    updateProfile(req: UpdateProfileRequest): Promise<User>;
    deleteAccount(): Promise<void>;
    favoriteIds(): Promise<UUID[]>;
    favoriteStations(from?: GeoPoint): Promise<StationSearchResult[]>;
    addFavorite(stationId: UUID): Promise<void>;
    removeFavorite(stationId: UUID): Promise<void>;
    addVehicle(input: VehicleInput): Promise<Vehicle>;
    updateVehicle(id: UUID, input: Partial<VehicleInput>): Promise<Vehicle>;
    removeVehicle(id: UUID): Promise<void>;
  };

  vendorPortal: {
    getMyVendor(): Promise<Vendor>;
    updateMyVendor(patch: VendorProfileUpdate): Promise<Vendor>;
    dashboard(): Promise<VendorDashboard>;
    listStations(): Promise<Station[]>;
    getStation(id: UUID): Promise<Station>;
    createStation(input: StationInput): Promise<Station>;
    updateStation(id: UUID, input: StationInput): Promise<Station>;
    deleteStation(id: UUID): Promise<void>;
    setConnectorStatus(stationId: UUID, connectorId: UUID, status: ConnectorStatus): Promise<Connector>;
    issues(): Promise<IssueReport[]>;
    updateIssue(id: UUID, status: IssueStatus): Promise<IssueReport>;
    reviews(): Promise<Review[]>;
    replyToReview(reviewId: UUID, message: string): Promise<Review>;
    listApiKeys(): Promise<ApiKey[]>;
    createApiKey(req: CreateApiKeyRequest): Promise<CreatedApiKey>;
    revokeApiKey(id: UUID): Promise<void>;
    // Super app: partner services, bookings, earnings and payouts
    listServices(): Promise<PartnerService[]>;
    createService(input: ServiceInput): Promise<PartnerService>;
    updateService(id: UUID, input: ServiceInput): Promise<PartnerService>;
    deleteService(id: UUID): Promise<void>;
    listBookings(status?: ServiceBooking['status']): Promise<ServiceBooking[]>;
    updateBookingStatus(id: UUID, req: UpdateBookingStatusRequest): Promise<ServiceBooking>;
    earnings(days?: number): Promise<VendorEarnings>;
    payouts(): Promise<Payout[]>;
    /** Self-serve plan switch; rules in canChangePlanSelfServe (409 CONFLICT when blocked). */
    changeCommissionPlan(req: ChangeCommissionPlanRequest): Promise<Vendor>;
    /** null when the partner has not added one yet. */
    getPayoutAccount(): Promise<PayoutAccount | null>;
    setPayoutAccount(input: PayoutAccountInput): Promise<PayoutAccount>;
  };

  admin: {
    listVendors(status?: VendorStatus): Promise<Vendor[]>;
    setVendorStatus(id: UUID, status: VendorStatus, reason?: string): Promise<Vendor>;
    stats(): Promise<AdminStats>;
    revenue(days?: number): Promise<PlatformRevenue>;
    setVendorCommission(id: UUID, req: UpdateVendorCommissionRequest): Promise<Vendor>;
  };

  /** Demo-mode only helpers (no-ops / rejects in http mode). */
  demo: {
    /** Wipes on-device demo data and re-seeds. */
    reset(): Promise<void>;
    /** Approves the signed-in vendor immediately (simulates platform verification). */
    approveMyVendor(): Promise<Vendor>;
  };
}

/** Bridge between the API adapters and the session store (token access & refresh callbacks). */
export interface AuthBridge {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  onTokensRefreshed(tokens: AuthTokens): void;
  onSessionExpired(): void;
}
