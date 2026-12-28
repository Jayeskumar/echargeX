/** Copy pools for the synthetic dataset (reviews, replies, descriptions). All people are fictional. */
import type { VenueType } from './places';

export const REVIEWER_NAMES: readonly string[] = [
  'Rahul Verma', 'Sneha Kulkarni', 'Arjun Reddy', 'Meera Pillai', 'Karthik Subramanian', 'Ishita Bose',
  'Vivek Menon', 'Divya Raghavan', 'Siddharth Jain', 'Pooja Deshpande', 'Nikhil Agarwal', 'Ananya Krishnan',
  'Rohit Malhotra', 'Lakshmi Narayanan', 'Farhan Qureshi', 'Neha Joshi', 'Aditya Rao', 'Shreya Ghosh',
  'Manish Patel', 'Kavitha Ramesh', 'Abhishek Singh', 'Tanvi Shetty', 'Gaurav Mehta', 'Revathi Iyer',
  'Harsha Gowda', 'Zoya Khan', 'Prakash Hegde', 'Nandini Saxena', 'Vikas Choudhary', 'Aishwarya Nair',
  'Sameer Kapoor', 'Deepa Varghese', 'Yash Thakur', 'Priyanka Das', 'Imran Sheikh', 'Bhavna Trivedi',
  'Suresh Babu', 'Ritika Arora', 'Joseph Mathew', 'Anil Kumble Rao',
];

export const POSITIVE_COMMENTS: readonly string[] = [
  'Charged from 20 to 80% in about 40 minutes. Smooth experience, will come again.',
  'Very convenient location. Staff helped me with the app payment, super quick.',
  'Clean bays, clear signage and the charger started on the first try. Excellent.',
  'Good speed on the DC charger, got close to rated power. Restrooms were clean too.',
  'Reliable spot, I use it every week on my way to office. Never had an issue.',
  'Plenty of parking and both connectors were free when I reached. Happy!',
  'Price is fair for a fast charger. Grabbed a coffee while the car charged.',
  'Easy to find, well lit at night and security guard was around. Felt safe.',
  'UPI payment worked smoothly, no need to install yet another app. Nice.',
  'Best charger in the area honestly. Live status on eChargeX was accurate.',
  'Charging bays are covered so no issue even during the rain. Good job.',
  'Quick top-up before a long drive. Food court nearby is a bonus.',
  'Attendant was polite and moved a petrol car out of the EV bay for me.',
  'Consistent 50+ kW on my Nexon EV. Highly recommended for quick stops.',
  'Booked nothing, just walked in and plugged in. Hassle-free.',
  'Kids area and clean washrooms make this a perfect highway halt.',
  'Status shown in the app matched reality. That is rare, thank you!',
  'Smooth session, the receipt came on WhatsApp within a minute.',
];

export const NEUTRAL_COMMENTS: readonly string[] = [
  'Decent charger but the queue on weekends can be long. Plan accordingly.',
  'Charging speed was okay, not the full rated power though.',
  'Location is fine, signage could be better. Took me two rounds to find it.',
  'Works fine, but parking charges on top of energy price add up.',
  'One connector was free, the other was being used by a cab. Average wait.',
  'Got around 25 kW only, maybe the car was the limit. Otherwise ok.',
  'Good enough for a top-up. Restroom maintenance needs improvement.',
  'App kept asking to retry payment but finally worked on the third attempt.',
  'Fine for AC charging while shopping. Not great if you are in a hurry.',
  'Bays are a bit tight for SUVs. Charger itself worked well.',
];

export const NEGATIVE_COMMENTS: readonly string[] = [
  'Charger was showing available but did not start the session. Wasted 30 minutes.',
  'ICE cars parked in both EV bays and no one to help. Very disappointing.',
  'Connector cable is damaged, please fix it before someone gets hurt.',
  'Session stopped at 45% without any reason. Had to restart twice.',
  'Too expensive compared to other chargers nearby for the speed you get.',
  'Station was closed even though the timings said open. Please update hours.',
  'Screen is not working, could not see the charging progress at all.',
  'Payment got debited but charging never started. Refund took a week.',
  'Only one of the three chargers was working. Long wait in the sun.',
  'Very slow charging, barely 10 kW on a DC charger. Not worth it.',
  'Security did not allow entry without paying full parking. Poor experience.',
];

export const VENDOR_REPLIES_POSITIVE: readonly string[] = [
  'Thank you for charging with us! See you again soon.',
  'Glad you had a smooth session. Thanks for the kind words!',
  'Thanks for the feedback — we have shared it with the site team.',
];

export const VENDOR_REPLIES_NEGATIVE: readonly string[] = [
  'Sorry about this. Our field team inspected the charger and it is working normally now. Please reach our helpline if it happens again.',
  'We apologise for the inconvenience. We have raised this with the site owner and added signage for the EV bays.',
  'Sorry for the trouble. Please share your session id with our support team and we will process the refund on priority.',
  'Thanks for flagging this — a technician visit is scheduled and we will update the status in the app.',
];

export const DESCRIPTIONS: Record<VenueType, readonly string[]> = {
  MALL: [
    'Charging bays on the basement level near the lift lobby. Shop or dine while your car charges.',
    'EV bays are marked in green on the parking level. Show your parking ticket at the exit for EV validation.',
  ],
  TECH_PARK: [
    'Visitor charging inside the tech park campus. Collect a visitor pass at the main gate.',
    'Charging bays next to the multi-level parking entry. Ideal for all-day AC charging while at work.',
  ],
  HOTEL: [
    'Charging available in the hotel forecourt. Valet can plug in your car on request.',
    'Guest and visitor charging near the porch. Enjoy the café while you top up.',
  ],
  FUEL: [
    'Fast chargers at the fuel station forecourt with a convenience store and clean washrooms.',
    'Dedicated EV island beside the fuel pumps. Attendant available for assistance.',
  ],
  HIGHWAY: [
    'Highway fast-charging plaza with food court, clean restrooms and staff on site round the clock.',
    'Plan your top-up here: high-power DC chargers, covered waiting area and a dhaba next door.',
  ],
  AIRPORT: [
    'Located in the airport car park. Charge while you pick up or drop off; standard parking charges apply.',
    'EV bays near the arrivals pick-up zone, with AC chargers for long stays and DC for quick top-ups.',
  ],
  HUB: [
    'Dedicated multi-charger hub with high-power DC chargers, lounge seating and Wi-Fi.',
    'Purpose-built charging hub open round the clock with CCTV and on-site support.',
  ],
  RESTAURANT: [
    'Charge while you dine. Bays are in front of the restaurant row; ask staff for help.',
    'Street-side charging bays in a popular food street. Grab a bite while you charge.',
  ],
  OFFICE: [
    'Charging bays in the office complex basement. Visitors register at the security desk.',
    'Workplace charging open to the public during office hours.',
  ],
  RESIDENTIAL: [
    'Neighbourhood charging point open to the public. Please keep the bays free once charged.',
    'Community charger in a residential area; slow AC charging ideal for overnight top-ups.',
  ],
  METRO: [
    'Park-and-ride charging at the metro station parking. Charge while you commute.',
    'Charging bays inside the metro parking lot; metro parking tariff applies.',
  ],
  HOSPITAL: [
    'Charging in the hospital visitor parking. Please prioritise emergency vehicles.',
  ],
};

/** Ratings band of a partner-service review comment pool. */
export type ServiceReviewTone = 'positive' | 'mixed' | 'negative';

/**
 * Short driver comments on completed partner-service bookings, by category and tone
 * (positive = 4–5 stars, mixed = 3, negative = 1–2). All fictional.
 */
export const SERVICE_REVIEW_COMMENTS: Record<
  'BATTERY_SWAP' | 'EV_SERVICE' | 'HOME_CHARGER_INSTALL' | 'ROADSIDE_ASSISTANCE' | 'EV_RENTAL' | 'INSURANCE' | 'ACCESSORIES' | 'GENERIC',
  Record<ServiceReviewTone, readonly string[]>
> = {
  BATTERY_SWAP: {
    positive: [
      'Swap done in 3 minutes flat. Back on the road for my next delivery.',
      'Kiosk was easy to use and the new pack showed 100%. Very handy.',
      'I use this daily for food deliveries, saves me so much time.',
      'Quick and smooth. The attendant helped me the first time.',
      'Fully charged pack, zero waiting. Exactly what I needed.',
      'Good coverage near my area, never waited more than 5 mins.',
    ],
    mixed: [
      'Swap was fine but the kiosk ran out of packs, had to wait 15 mins.',
      'Okay service. App showed the station open but the shutter was down.',
    ],
    negative: ['Pack I got was only at 80%. Not what I paid for.', 'Kiosk kept rejecting my battery, finally the attendant did it manually.'],
  },
  EV_SERVICE: {
    positive: [
      'Technician knew EVs well and explained the battery report clearly.',
      'Picked up and dropped the car on time. Car came back washed too!',
      'Transparent pricing, no surprise charges. Will book again.',
      'Very professional. They kept me updated on WhatsApp throughout.',
      'Brake noise is gone. Good job by the team.',
      'Done within the promised time. Waiting area was comfortable.',
      'Doorstep service saved me half a day. Highly recommend.',
    ],
    mixed: ['Work was good but they were 40 minutes late for the slot.', 'Service okay, but I had to call twice to get an update.'],
    negative: ['Car was ready a day late and nobody called to inform. Not happy.', 'Charged extra for a filter I did not ask for.'],
  },
  HOME_CHARGER_INSTALL: {
    positive: [
      'Neat wiring, and the electrician even helped me set up the app.',
      'Installation done in one visit. Our society secretary was impressed!',
      'Survey was thorough, they checked the earthing properly.',
      'Charger working perfectly since the install. Clean job, no mess left.',
      'Team handled the RWA paperwork too. Big relief.',
    ],
    mixed: ['Install was fine but took two visits because of a missing MCB.', 'Good work, though they left some cable scraps behind.'],
    negative: ['Electrician did not turn up for the first slot. Had to rebook.'],
  },
  ROADSIDE_ASSISTANCE: {
    positive: [
      'Van reached me in 35 minutes on the ORR. Lifesaver!',
      'Got enough charge to reach the next station. Very polite driver.',
      'Flatbed came quickly and they handled the car carefully.',
      'Called at 11 pm and they still came. Thank you so much.',
      'Live tracking was accurate and the technician was very helpful.',
    ],
    mixed: ['Help came, but it took over an hour. It was raining badly though.'],
    negative: ['Waited nearly 2 hours for the tow. Too slow for an emergency.'],
  },
  EV_RENTAL: {
    positive: [
      'Car was clean and charged to 90% as promised. Smooth pickup.',
      'Great for a weekend trip, the highway chargers on the route worked fine.',
      'Hassle-free booking and return. Scooter was in good condition.',
      'First time driving an EV, the team explained everything patiently.',
      'Good value compared to a cab for the whole day.',
    ],
    mixed: ['Car was fine but pickup took 30 minutes because of paperwork.'],
    negative: ['Battery was only at 60% at pickup. Had to charge before leaving.'],
  },
  INSURANCE: {
    positive: [
      'Policy issued within minutes. Simple process, no paperwork.',
      'Agent explained the battery cover clearly. Good value.',
      'My cable theft claim was settled in a week. Impressed.',
      'Much cheaper than the dealer quote for the same cover.',
    ],
    mixed: ['Policy is fine, but the PDF came only the next day.'],
    negative: ['Too many follow-up calls after buying the policy.'],
  },
  ACCESSORIES: {
    positive: [
      'Cable is sturdy and well made. Delivered in two days.',
      'Works perfectly on my home socket. Good build quality.',
      'Exactly as described, and the carry bag is a nice touch.',
      'Fast delivery and very well packed.',
      'Fits my wall perfectly, the cables are finally organised.',
    ],
    mixed: ['Product is good but delivery took a day longer than promised.'],
    negative: ['Dust caps were missing from the kit. Support is checking.'],
  },
  GENERIC: {
    positive: [
      'Good experience overall, will recommend to friends.',
      'Paid from the wallet and the booking was confirmed instantly.',
      'Smooth from booking to completion.',
      'Polite staff and right on time.',
      'Value for money.',
    ],
    mixed: ['Decent, but there is room for improvement.'],
    negative: ['Not worth the price this time.'],
  },
};
