/**
 * Curated, real-world locations for the demo dataset.
 *
 * Coordinates point at real localities / landmarks in Indian cities and highway corridors so the map
 * looks believable. The charging networks operating them are FICTIONAL (see vendors.ts) — no real
 * charge-point operator, availability or price is represented here.
 */

export type VendorCode = 'VLT' | 'CNS' | 'AMW' | 'GLF' | 'ZAP' | 'MVT' | 'KNQ' | 'SPW' | 'TVH' | 'OHM';

export type VenueType =
  | 'MALL'
  | 'TECH_PARK'
  | 'HOTEL'
  | 'FUEL'
  | 'HIGHWAY'
  | 'AIRPORT'
  | 'HUB'
  | 'RESTAURANT'
  | 'OFFICE'
  | 'RESIDENTIAL'
  | 'METRO'
  | 'HOSPITAL';

/** Reporting group (city or highway corridor). */
export type PlaceRegion =
  | 'Bengaluru'
  | 'Chennai'
  | 'Mumbai'
  | 'Pune'
  | 'Hyderabad'
  | 'Delhi NCR'
  | 'Kochi'
  | 'Ahmedabad'
  | 'Jaipur'
  | 'Highways';

export interface PlaceSeed {
  key: string;
  vendor: VendorCode;
  venue: VenueType;
  /** Venue label; combined with the vendor's naming pattern to form the station name. */
  label: string;
  line1: string;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  lat: number;
  lng: number;
  region: PlaceRegion;
  /** Highway corridor name (highway stations only). */
  corridor?: string;
  /** Draft listing (vendor demo): not visible to drivers. */
  unpublished?: boolean;
}

type Row = [key: string, vendor: VendorCode, venue: VenueType, label: string, line1: string, locality: string, pin: string, lat: number, lng: number];

function group(region: PlaceRegion, city: string, state: string, rows: Row[], extra: Partial<PlaceSeed> = {}): PlaceSeed[] {
  return rows.map(([key, vendor, venue, label, line1, locality, postalCode, lat, lng]) => ({
    key,
    vendor,
    venue,
    label,
    line1,
    locality,
    city,
    state,
    postalCode,
    lat,
    lng,
    region,
    ...extra,
  }));
}

const BENGALURU = group('Bengaluru', 'Bengaluru', 'Karnataka', [
  ['blr-phoenix-wf', 'VLT', 'MALL', 'Phoenix Marketcity', 'Whitefield Main Road, Mahadevapura', 'Mahadevapura', '560048', 12.997, 77.6963],
  ['blr-orion', 'CNS', 'MALL', 'Orion Mall basement P2', 'Brigade Gateway, Dr Rajkumar Road', 'Rajajinagar', '560055', 13.0108, 77.5549],
  ['blr-nexus-kor', 'AMW', 'MALL', 'Nexus Koramangala', 'Hosur Road, 7th Block', 'Koramangala', '560095', 12.9346, 77.6113],
  ['blr-kor-5b', 'VLT', 'HUB', 'Koramangala 5th Block', '80 Feet Road, 5th Block', 'Koramangala', '560095', 12.9352, 77.6245],
  ['blr-indira-100ft', 'ZAP', 'RESTAURANT', '100 Feet Road Indiranagar', '100 Feet Road, HAL 2nd Stage', 'Indiranagar', '560038', 12.9719, 77.6412],
  ['blr-cmh-road', 'MVT', 'METRO', 'Indiranagar Metro Parking', 'CMH Road, near Indiranagar Metro', 'Indiranagar', '560038', 12.9783, 77.6387],
  ['blr-itpl', 'GLF', 'TECH_PARK', 'ITPL Tech Park', 'ITPL Main Road, Pattandur Agrahara', 'Whitefield', '560066', 12.9855, 77.7366],
  ['blr-shantiniketan', 'SPW', 'MALL', 'Nexus Shantiniketan', 'ITPL Main Road, Hoodi', 'Whitefield', '560048', 12.9893, 77.7282],
  ['blr-hsr-27main', 'VLT', 'RESTAURANT', 'HSR 27th Main', '27th Main Road, Sector 1', 'HSR Layout', '560102', 12.9116, 77.6474],
  ['blr-hsr-bda', 'KNQ', 'HUB', 'HSR BDA Complex', 'BDA Complex Road, Sector 6', 'HSR Layout', '560102', 12.9095, 77.6386],
  ['blr-ecity-1', 'VLT', 'TECH_PARK', 'Electronic City Phase 1', 'Hosur Road, Electronics City Phase 1', 'Electronic City', '560100', 12.8452, 77.6602],
  ['blr-ecity-2', 'ZAP', 'FUEL', 'Electronic City Phase 2', 'Phase 2 Main Road, Electronics City', 'Electronic City', '560100', 12.839, 77.677],
  ['blr-manyata', 'CNS', 'TECH_PARK', 'Manyata Tech Park', 'Outer Ring Road, Nagavara', 'Hebbal', '560045', 13.0475, 77.6206],
  ['blr-esteem', 'SPW', 'MALL', 'Esteem Mall Hebbal', 'Bellary Road, Hebbal', 'Hebbal', '560024', 13.045, 77.5947],
  ['blr-ub-city', 'VLT', 'MALL', 'UB City', 'Vittal Mallya Road', 'MG Road', '560001', 12.9716, 77.596],
  ['blr-brigade-rd', 'MVT', 'HUB', 'Brigade Road Multi-level Parking', 'Brigade Road, Shanthala Nagar', 'MG Road', '560001', 12.9722, 77.6071],
  ['blr-jayanagar-4', 'AMW', 'RESTAURANT', 'Jayanagar 4th Block', '11th Main Road, 4th Block', 'Jayanagar', '560011', 12.925, 77.5838],
  ['blr-jpnagar', 'KNQ', 'HUB', 'JP Nagar 6th Phase', '24th Main Road, JP Nagar 6th Phase', 'JP Nagar', '560078', 12.9063, 77.5857],
  ['blr-yelahanka', 'GLF', 'FUEL', 'Yelahanka New Town', 'Doddaballapur Road, Yelahanka New Town', 'Yelahanka', '560064', 13.1007, 77.5963],
  ['blr-marathahalli', 'ZAP', 'HUB', 'Marathahalli ORR', 'Outer Ring Road, Marathahalli', 'Marathahalli', '560037', 12.9569, 77.7011],
  ['blr-kia-p4', 'VLT', 'AIRPORT', 'Kempegowda Airport P4 Parking', 'Kempegowda International Airport, Devanahalli', 'Devanahalli', '560300', 13.1986, 77.7066],
  ['blr-airport-road', 'TVH', 'HIGHWAY', 'Airport Road Chikkajala', 'Bellary Road (NH44), Chikkajala', 'Chikkajala', '562157', 13.1652, 77.6275],
  ['blr-nice-kanakapura', 'TVH', 'HIGHWAY', 'NICE Road Kanakapura Junction', 'NICE Road, Thalaghattapura', 'Thalaghattapura', '560062', 12.8722, 77.544],
  ['blr-meenakshi', 'CNS', 'MALL', 'Royal Meenakshi Mall', 'Bannerghatta Main Road, Hulimavu', 'Bannerghatta Road', '560076', 12.8761, 77.5952],
  ['blr-sarjapur', 'AMW', 'TECH_PARK', 'Sarjapur Road', 'Sarjapur Main Road, Kaikondrahalli', 'Sarjapur Road', '560035', 12.9128, 77.6772],
  ['blr-ecoworld', 'SPW', 'TECH_PARK', 'Bellandur Ecoworld', 'Devarabisanahalli, Outer Ring Road', 'Bellandur', '560103', 12.9263, 77.6812],
  ['blr-mantri', 'MVT', 'MALL', 'Mantri Square Mall', 'Sampige Road, Malleshwaram', 'Malleshwaram', '560003', 12.9917, 77.5708],
  ['blr-banashankari', 'GLF', 'FUEL', 'Banashankari 2nd Stage', 'Kanakapura Road, Banashankari 2nd Stage', 'Banashankari', '560070', 12.9255, 77.5468],
  ['blr-yeshwanthpur', 'KNQ', 'METRO', 'Yeshwanthpur Metro', 'Tumkur Road, Yeshwanthpur', 'Yeshwanthpur', '560022', 13.023, 77.5504],
  ['blr-krpuram', 'ZAP', 'FUEL', 'KR Puram Tin Factory', 'Old Madras Road, KR Puram', 'KR Puram', '560036', 12.9985, 77.6705],
  ['blr-hennur', 'CNS', 'RESTAURANT', 'Hennur Main Road', 'Hennur Main Road, Kalyan Nagar', 'Hennur', '560043', 13.0358, 77.6431],
  ['blr-kengeri', 'GLF', 'FUEL', 'Kengeri Satellite Town', 'Mysuru Road, Kengeri', 'Kengeri', '560060', 12.9077, 77.4826],
  ['blr-egl', 'VLT', 'OFFICE', 'Domlur Business Park', 'Intermediate Ring Road, Domlur', 'Domlur', '560071', 12.9539, 77.6413],
  ['blr-ulsoor', 'SPW', 'HOTEL', 'Ulsoor Lakefront', 'Kensington Road, Halasuru', 'Ulsoor', '560008', 12.9817, 77.6197],
  ['blr-basavanagudi', 'AMW', 'RESTAURANT', 'Bull Temple Road', 'Bull Temple Road, Basavanagudi', 'Basavanagudi', '560004', 12.9422, 77.568],
  ['blr-rtnagar', 'MVT', 'RESIDENTIAL', 'RT Nagar', 'RT Nagar Main Road', 'RT Nagar', '560032', 13.0221, 77.5946],
  ['blr-silkboard', 'ZAP', 'HUB', 'Silk Board Junction', 'Hosur Road, Bommanahalli', 'Bommanahalli', '560068', 12.9177, 77.6233],
  ['blr-brookefield', 'KNQ', 'HOSPITAL', 'Brookefield', 'ITPL Main Road, Brookefield', 'Brookefield', '560037', 12.967, 77.7186],
  ['blr-kor-3b', 'SPW', 'OFFICE', 'Koramangala 3rd Block', 'Jyoti Nivas College Road, 3rd Block', 'Koramangala', '560034', 12.933, 77.616],
  ['blr-varthur', 'VLT', 'HUB', 'Whitefield Varthur Road', 'Varthur Main Road, Ramagondanahalli', 'Whitefield', '560066', 12.9628, 77.7499],
]);

/** Vendor-demo drafts (unpublished): only visible in the Voltaro vendor portal. */
const BENGALURU_DRAFTS = group(
  'Bengaluru',
  'Bengaluru',
  'Karnataka',
  [
    ['blr-vlt-bellandur-draft', 'VLT', 'HUB', 'Bellandur Gate (coming soon)', 'Sarjapur–Marathahalli ORR, Bellandur', 'Bellandur', '560103', 12.9255, 77.676],
    ['blr-vlt-rrnagar-draft', 'VLT', 'RESIDENTIAL', 'RR Nagar Residency (coming soon)', 'Ideal Homes Township Road, Rajarajeshwari Nagar', 'RR Nagar', '560098', 12.9274, 77.5155],
  ],
  { unpublished: true },
);

const CHENNAI = group('Chennai', 'Chennai', 'Tamil Nadu', [
  ['maa-phoenix', 'CNS', 'MALL', 'Phoenix Marketcity Velachery', 'Velachery Main Road', 'Velachery', '600042', 12.9915, 80.217],
  ['maa-express-ave', 'AMW', 'MALL', 'Express Avenue', 'Whites Road, Royapettah', 'Royapettah', '600014', 13.0587, 80.2641],
  ['maa-tnagar', 'ZAP', 'RESTAURANT', 'Pondy Bazaar', 'Thyagaraya Road, T. Nagar', 'T. Nagar', '600017', 13.0418, 80.2341],
  ['maa-tidel', 'GLF', 'TECH_PARK', 'Taramani Tech Corridor', 'Rajiv Gandhi Salai (OMR), Taramani', 'Taramani', '600113', 12.9886, 80.2486],
  ['maa-sholinganallur', 'VLT', 'HUB', 'Sholinganallur OMR', 'Rajiv Gandhi Salai (OMR), Sholinganallur', 'Sholinganallur', '600119', 12.901, 80.2279],
  ['maa-annanagar', 'SPW', 'RESTAURANT', 'Anna Nagar 2nd Avenue', '2nd Avenue, Anna Nagar', 'Anna Nagar', '600040', 13.085, 80.2101],
  ['maa-airport', 'MVT', 'AIRPORT', 'Chennai Airport Multi-level Parking', 'GST Road, Meenambakkam', 'Meenambakkam', '600027', 12.9822, 80.1636],
  ['maa-adyar', 'KNQ', 'OFFICE', 'Adyar', 'Lattice Bridge Road, Adyar', 'Adyar', '600020', 13.0067, 80.257],
  ['maa-ecr', 'CNS', 'FUEL', 'ECR Neelankarai', 'East Coast Road, Neelankarai', 'Neelankarai', '600115', 12.9487, 80.2595],
  ['maa-guindy', 'AMW', 'TECH_PARK', 'Guindy Industrial Estate', 'SIDCO Industrial Estate, Guindy', 'Guindy', '600032', 13.0107, 80.212],
]);

const MUMBAI = [
  ...group('Mumbai', 'Mumbai', 'Maharashtra', [
    ['bom-bkc', 'VLT', 'OFFICE', 'Bandra Kurla Complex', 'G Block, Bandra Kurla Complex', 'BKC', '400051', 19.064, 72.8679],
    ['bom-palladium', 'CNS', 'MALL', 'Phoenix Palladium', 'Senapati Bapat Marg, Lower Parel', 'Lower Parel', '400013', 18.9947, 72.8258],
    ['bom-andheri-e', 'ZAP', 'HUB', 'Andheri East (Chakala)', 'Andheri–Kurla Road, Chakala', 'Andheri East', '400093', 19.1136, 72.8697],
    ['bom-powai', 'GLF', 'RESTAURANT', 'Hiranandani Gardens', 'Central Avenue, Hiranandani Gardens', 'Powai', '400076', 19.1176, 72.906],
    ['bom-inorbit-malad', 'AMW', 'MALL', 'Inorbit Mall Malad', 'Link Road, Malad West', 'Malad West', '400064', 19.173, 72.8355],
    ['bom-worli', 'KNQ', 'HOTEL', 'Worli Sea Face', 'Khan Abdul Gaffar Khan Road, Worli', 'Worli', '400018', 19.0176, 72.815],
    ['bom-juhu', 'CNS', 'HOTEL', 'Juhu Tara Road', 'Juhu Tara Road, Juhu', 'Juhu', '400049', 19.1075, 72.8263],
    ['bom-chembur', 'ZAP', 'FUEL', 'Chembur', 'Sion–Trombay Road, Chembur', 'Chembur', '400071', 19.0522, 72.9005],
    ['bom-oberoi', 'GLF', 'MALL', 'Oberoi Mall Goregaon', 'Western Express Highway, Goregaon East', 'Goregaon East', '400063', 19.1739, 72.8604],
    ['bom-colaba', 'MVT', 'RESTAURANT', 'Colaba Causeway', 'Shahid Bhagat Singh Road, Colaba', 'Colaba', '400005', 18.9067, 72.8147],
  ]),
  ...group('Mumbai', 'Navi Mumbai', 'Maharashtra', [
    ['bom-vashi', 'MVT', 'HUB', 'Vashi Palm Beach Road', 'Sector 30A, Vashi', 'Vashi', '400703', 19.0659, 72.9988],
  ]),
  ...group('Mumbai', 'Thane', 'Maharashtra', [
    ['bom-viviana', 'SPW', 'MALL', 'Viviana Mall Thane', 'Eastern Express Highway, Thane West', 'Thane West', '400606', 19.2087, 72.9714],
  ]),
];

const PUNE = group('Pune', 'Pune', 'Maharashtra', [
  ['pnq-phoenix', 'VLT', 'MALL', 'Phoenix Marketcity Viman Nagar', 'Nagar Road, Viman Nagar', 'Viman Nagar', '411014', 18.5622, 73.9167],
  ['pnq-hinjewadi', 'GLF', 'TECH_PARK', 'Hinjewadi Phase 1', 'Rajiv Gandhi Infotech Park, Phase 1', 'Hinjewadi', '411057', 18.5913, 73.7389],
  ['pnq-kp-lane7', 'CNS', 'RESTAURANT', 'Koregaon Park Lane 7', 'North Main Road, Koregaon Park', 'Koregaon Park', '411001', 18.5362, 73.894],
  ['pnq-baner', 'AMW', 'HUB', 'Baner Road', 'Baner Road, Baner', 'Baner', '411045', 18.559, 73.7868],
  ['pnq-eon', 'ZAP', 'TECH_PARK', 'Kharadi IT Park', 'Kharadi South Main Road', 'Kharadi', '411014', 18.5515, 73.9497],
  ['pnq-magarpatta', 'SPW', 'OFFICE', 'Magarpatta City', 'Magarpatta City, Hadapsar', 'Hadapsar', '411013', 18.515, 73.928],
  ['pnq-fc-road', 'KNQ', 'RESTAURANT', 'FC Road', 'Fergusson College Road, Shivajinagar', 'Shivajinagar', '411004', 18.5236, 73.8412],
  ['pnq-airport', 'MVT', 'AIRPORT', 'Pune Airport', 'New Airport Road, Lohegaon', 'Lohegaon', '411032', 18.5793, 73.9089],
  ['pnq-aundh', 'GLF', 'FUEL', 'Aundh ITI Road', 'ITI Road, Aundh', 'Aundh', '411007', 18.558, 73.8075],
]);

const HYDERABAD = group('Hyderabad', 'Hyderabad', 'Telangana', [
  ['hyd-cyber-towers', 'ZAP', 'TECH_PARK', 'HITEC City', 'HITEC City Main Road, Madhapur', 'HITEC City', '500081', 17.4504, 78.381],
  ['hyd-gachibowli', 'VLT', 'HUB', 'Gachibowli', 'Old Mumbai Highway, Gachibowli', 'Gachibowli', '500032', 17.4401, 78.3489],
  ['hyd-inorbit', 'CNS', 'MALL', 'Inorbit Mall Cyberabad', 'Mindspace Road, Madhapur', 'Madhapur', '500081', 17.4346, 78.3867],
  ['hyd-banjara', 'AMW', 'HOTEL', 'Banjara Hills Road No. 1', 'Road No. 1, Banjara Hills', 'Banjara Hills', '500034', 17.4126, 78.4386],
  ['hyd-jubilee', 'GLF', 'RESTAURANT', 'Jubilee Hills Checkpost', 'Road No. 36, Jubilee Hills', 'Jubilee Hills', '500033', 17.4305, 78.4071],
  ['hyd-kondapur', 'SPW', 'RESIDENTIAL', 'Kondapur', 'Botanical Garden Road, Kondapur', 'Kondapur', '500084', 17.4632, 78.3633],
  ['hyd-begumpet', 'KNQ', 'OFFICE', 'Begumpet', 'Sardar Patel Road, Begumpet', 'Begumpet', '500016', 17.444, 78.4627],
  ['hyd-airport', 'MVT', 'AIRPORT', 'Hyderabad Airport', 'Airport Approach Road, Shamshabad', 'Shamshabad', '501218', 17.2403, 78.4294],
  ['hyd-kphb', 'ZAP', 'MALL', 'KPHB Mall', 'JNTU Road, KPHB Colony', 'Kukatpally', '500072', 17.4851, 78.389],
  ['hyd-paradise', 'CNS', 'FUEL', 'Paradise Circle', 'MG Road, Secunderabad', 'Secunderabad', '500003', 17.4436, 78.4878],
]);

const DELHI_NCR = [
  ...group('Delhi NCR', 'New Delhi', 'Delhi', [
    ['del-cp', 'VLT', 'METRO', 'Connaught Place Inner Circle', 'Block A, Inner Circle, Connaught Place', 'Connaught Place', '110001', 28.6315, 77.2167],
    ['del-saket', 'CNS', 'MALL', 'Saket District Centre', 'District Centre, Saket', 'Saket', '110017', 28.5286, 77.219],
    ['del-aerocity', 'MVT', 'HOTEL', 'Aerocity', 'Asset Area 4, Hospitality District, Aerocity', 'Aerocity', '110037', 28.5494, 77.1209],
    ['del-nehru-place', 'ZAP', 'OFFICE', 'Nehru Place', 'Nehru Place Commercial Complex', 'Nehru Place', '110019', 28.5492, 77.2526],
    ['del-dwarka', 'GLF', 'METRO', 'Dwarka Sector 21 Metro', 'Sector 21, Dwarka', 'Dwarka', '110077', 28.5522, 77.0583],
    ['del-rajouri', 'AMW', 'RESTAURANT', 'Rajouri Garden', 'Main Market, Rajouri Garden', 'Rajouri Garden', '110027', 28.6492, 77.122],
  ]),
  ...group('Delhi NCR', 'Gurugram', 'Haryana', [
    ['ggn-cyberhub', 'VLT', 'TECH_PARK', 'Cyber City', 'Cyber City, DLF Phase 2', 'Cyber City', '122002', 28.495, 77.0895],
    ['ggn-ambience', 'KNQ', 'MALL', 'Ambience Island', 'NH48, Ambience Island', 'DLF Phase 3', '122002', 28.5048, 77.0966],
    ['ggn-golf-course', 'SPW', 'HUB', 'Golf Course Road', 'Golf Course Road, Sector 43', 'Sector 43', '122009', 28.4573, 77.0998],
    ['ggn-sohna', 'ZAP', 'FUEL', 'Sohna Road', 'Sohna Road, Sector 49', 'Sector 49', '122018', 28.4136, 77.0425],
  ]),
  ...group('Delhi NCR', 'Noida', 'Uttar Pradesh', [
    ['noi-sec18', 'CNS', 'MALL', 'Sector 18 Mall', 'Sector 18, Atta Market', 'Sector 18', '201301', 28.5672, 77.3211],
    ['noi-sec62', 'AMW', 'TECH_PARK', 'Noida Sector 62', 'Institutional Area, Sector 62', 'Sector 62', '201309', 28.6247, 77.3689],
    ['noi-expressway', 'GLF', 'HUB', 'Noida Expressway Sector 135', 'Sector 135, Noida–Greater Noida Expressway', 'Sector 135', '201304', 28.4996, 77.4058],
  ]),
];

const KOCHI = group('Kochi', 'Kochi', 'Kerala', [
  ['cok-lulu', 'VLT', 'MALL', 'Edappally Mall', 'NH66, Edappally', 'Edappally', '682024', 10.0271, 76.3083],
  ['cok-infopark', 'GLF', 'TECH_PARK', 'Infopark Kakkanad', 'Infopark Phase 1, Kakkanad', 'Kakkanad', '682042', 10.0089, 76.36],
  ['cok-marine-drive', 'CNS', 'RESTAURANT', 'Marine Drive', 'Shanmugham Road, Marine Drive', 'Marine Drive', '682031', 9.9816, 76.2759],
  ['cok-vyttila', 'MVT', 'HUB', 'Vyttila Mobility Hub', 'NH66, Vyttila', 'Vyttila', '682019', 9.9673, 76.3205],
  ['cok-fortkochi', 'SPW', 'HOTEL', 'Fort Kochi Heritage Zone', 'Princess Street, Fort Kochi', 'Fort Kochi', '682001', 9.9658, 76.2421],
  ['cok-airport', 'AMW', 'AIRPORT', 'Cochin Airport', 'Airport Road, Nedumbassery', 'Nedumbassery', '683111', 10.152, 76.3919],
  ['cok-panampilly', 'KNQ', 'RESIDENTIAL', 'Panampilly Nagar', 'Panampilly Avenue', 'Panampilly Nagar', '682036', 9.96, 76.293],
  ['cok-kaloor', 'ZAP', 'FUEL', 'Kaloor Stadium', 'Kaloor–Kadavanthra Road, Kaloor', 'Kaloor', '682017', 9.997, 76.3003],
]);

const AHMEDABAD = [
  ...group('Ahmedabad', 'Ahmedabad', 'Gujarat', [
    ['amd-iscon', 'GLF', 'HUB', 'SG Highway Iscon Cross Road', 'Sarkhej–Gandhinagar Highway, Satellite', 'Satellite', '380015', 23.027, 72.507],
    ['amd-alphaone', 'CNS', 'MALL', 'Vastrapur Lake Mall', 'Vastrapur Lake Road', 'Vastrapur', '380015', 23.0399, 72.5306],
    ['amd-cg-road', 'ZAP', 'RESTAURANT', 'CG Road', 'Chimanlal Girdharlal Road, Navrangpura', 'Navrangpura', '380009', 23.0313, 72.5602],
    ['amd-prahladnagar', 'AMW', 'OFFICE', 'Prahlad Nagar Corporate Road', 'Corporate Road, Prahlad Nagar', 'Prahlad Nagar', '380015', 23.012, 72.5108],
    ['amd-airport', 'MVT', 'AIRPORT', 'Ahmedabad Airport', 'Airport Road, Hansol', 'Hansol', '382475', 23.0734, 72.6266],
    ['amd-riverfront', 'SPW', 'HUB', 'Sabarmati Riverfront', 'Riverfront Road, Ellisbridge', 'Ellisbridge', '380006', 23.023, 72.573],
    ['amd-bodakdev', 'KNQ', 'HOTEL', 'Judges Bungalow Road', 'Judges Bungalow Road, Bodakdev', 'Bodakdev', '380054', 23.039, 72.511],
  ]),
  ...group('Ahmedabad', 'Gandhinagar', 'Gujarat', [
    ['amd-gift-city', 'VLT', 'TECH_PARK', 'GIFT City', 'Block 12, GIFT City', 'GIFT City', '382355', 23.1617, 72.6834],
  ]),
];

const JAIPUR = group('Jaipur', 'Jaipur', 'Rajasthan', [
  ['jai-wtp', 'CNS', 'MALL', 'Malviya Nagar Trade Park', 'JLN Marg, Malviya Nagar', 'Malviya Nagar', '302017', 26.8536, 75.8047],
  ['jai-cscheme', 'VLT', 'OFFICE', 'C-Scheme Ashok Marg', 'Ashok Marg, C-Scheme', 'C-Scheme', '302001', 26.9054, 75.807],
  ['jai-vaishali', 'AMW', 'RESTAURANT', 'Vaishali Nagar', 'Amrapali Marg, Vaishali Nagar', 'Vaishali Nagar', '302021', 26.9116, 75.743],
  ['jai-airport', 'MVT', 'AIRPORT', 'Jaipur Airport', 'Airport Road, Sanganer', 'Sanganer', '302029', 26.8242, 75.8122],
  ['jai-mansarovar', 'ZAP', 'RESIDENTIAL', 'Mansarovar', 'Madhyam Marg, Mansarovar', 'Mansarovar', '302020', 26.8505, 75.7628],
  ['jai-tonk-road', 'GLF', 'FUEL', 'Tonk Road Durgapura', 'Tonk Road, Durgapura', 'Durgapura', '302018', 26.851, 75.795],
  ['jai-amer-road', 'KNQ', 'HOTEL', 'Amer Road', 'Amer Road, near Jal Mahal', 'Amer Road', '302002', 26.9535, 75.8462],
  ['jai-sitapura', 'SPW', 'OFFICE', 'Sitapura Industrial Area', 'RIICO Industrial Area, Sitapura', 'Sitapura', '302022', 26.78, 75.83],
]);

type HwRow = [key: string, vendor: VendorCode, label: string, line1: string, city: string, state: string, pin: string, lat: number, lng: number];

function highway(corridor: string, rows: HwRow[]): PlaceSeed[] {
  return rows.map(([key, vendor, label, line1, city, state, postalCode, lat, lng]) => ({
    key,
    vendor,
    venue: 'HIGHWAY' as const,
    label,
    line1,
    locality: city,
    city,
    state,
    postalCode,
    lat,
    lng,
    region: 'Highways' as const,
    corridor,
  }));
}

const HIGHWAYS = [
  ...highway('Bengaluru–Mysuru Expressway', [
    ['hw-bidadi', 'TVH', 'Bidadi', 'NH275 Bengaluru–Mysuru Expressway, Bidadi', 'Bidadi', 'Karnataka', '562109', 12.7983, 77.3878],
    ['hw-channapatna', 'VLT', 'Channapatna', 'NH275, Channapatna Bypass', 'Channapatna', 'Karnataka', '562160', 12.6518, 77.2088],
    ['hw-maddur', 'TVH', 'Maddur', 'NH275, Maddur', 'Maddur', 'Karnataka', '571428', 12.5853, 77.0451],
    ['hw-srirangapatna', 'GLF', 'Srirangapatna', 'NH275, Srirangapatna', 'Srirangapatna', 'Karnataka', '571438', 12.4142, 76.704],
  ]),
  ...highway('Mumbai–Pune Expressway', [
    ['hw-khalapur', 'TVH', 'Khalapur Food Plaza', 'Mumbai–Pune Expressway, Khalapur', 'Khalapur', 'Maharashtra', '410202', 18.8216, 73.2733],
    ['hw-lonavala', 'ZAP', 'Lonavala', 'Old Mumbai–Pune Highway, Lonavala', 'Lonavala', 'Maharashtra', '410401', 18.7546, 73.4062],
    ['hw-urse', 'TVH', 'Urse Toll Plaza', 'Mumbai–Pune Expressway, Urse', 'Urse', 'Maharashtra', '410506', 18.7277, 73.6772],
  ]),
  ...highway('Delhi–Jaipur NH48', [
    ['hw-manesar', 'TVH', 'Manesar', 'NH48, IMT Manesar', 'Manesar', 'Haryana', '122051', 28.357, 76.938],
    ['hw-dharuhera', 'GLF', 'Dharuhera', 'NH48, Dharuhera', 'Dharuhera', 'Haryana', '123106', 28.2055, 76.7953],
    ['hw-behror', 'TVH', 'Behror Midway', 'NH48, Behror', 'Behror', 'Rajasthan', '301701', 27.8888, 76.2847],
    ['hw-shahpura', 'ZAP', 'Shahpura', 'NH48, Shahpura', 'Shahpura', 'Rajasthan', '303103', 27.39, 75.96],
  ]),
  ...highway('Chennai–Bengaluru NH48', [
    ['hw-hosur', 'VLT', 'Hosur', 'NH48, Zuzuvadi, Hosur', 'Hosur', 'Tamil Nadu', '635126', 12.7409, 77.8253],
    ['hw-krishnagiri', 'TVH', 'Krishnagiri', 'NH48, Krishnagiri Bypass', 'Krishnagiri', 'Tamil Nadu', '635001', 12.5266, 78.215],
    ['hw-vellore', 'TVH', 'Vellore Bypass', 'NH48, Sathuvachari', 'Vellore', 'Tamil Nadu', '632009', 12.935, 79.16],
    ['hw-sriperumbudur', 'MVT', 'Sriperumbudur', 'NH48, Sriperumbudur', 'Sriperumbudur', 'Tamil Nadu', '602105', 12.9675, 79.9419],
  ]),
];

export const PLACES: readonly PlaceSeed[] = [
  ...BENGALURU,
  ...BENGALURU_DRAFTS,
  ...CHENNAI,
  ...MUMBAI,
  ...PUNE,
  ...HYDERABAD,
  ...DELHI_NCR,
  ...KOCHI,
  ...AHMEDABAD,
  ...JAIPUR,
  ...HIGHWAYS,
];

/** Stations seeded fully offline (all connectors OUT_OF_SERVICE) to exercise the "offline" UI. */
export const OFFLINE_PLACE_KEYS: readonly string[] = ['del-rajouri', 'cok-kaloor', 'hw-shahpura'];

/** Stations offering complimentary charging (₹0/kWh). */
export const FREE_PLACE_KEYS: readonly string[] = ['blr-egl', 'pnq-magarpatta', 'cok-panampilly'];
