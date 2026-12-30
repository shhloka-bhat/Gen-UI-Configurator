export const cities = {
  BLR: ["Bengaluru", "Kempegowda International Airport", 13.2, 77.7],
  NAG: ["Nagpur", "Dr. Babasaheb Ambedkar International Airport", 21.1, 79.05],
  DEL: ["New Delhi", "Indira Gandhi International Airport", 28.56, 77.1],
  BOM: [
    "Mumbai",
    "Chhatrapati Shivaji Maharaj International Airport",
    19.09,
    72.87,
  ],
  HYD: ["Hyderabad", "Rajiv Gandhi International Airport", 17.24, 78.43],
  MAA: ["Chennai", "Chennai International Airport", 12.99, 80.17],
  PNQ: ["Pune", "Pune Airport", 18.58, 73.92],
  CCU: [
    "Kolkata",
    "Netaji Subhas Chandra Bose International Airport",
    22.65,
    88.45,
  ],
  GOI: ["Goa", "Dabolim Airport", 15.38, 73.83],
  AMD: [
    "Ahmedabad",
    "Sardar Vallabhbhai Patel International Airport",
    23.07,
    72.63,
  ],
  COK: ["Kochi", "Cochin International Airport", 10.15, 76.4],
  JAI: ["Jaipur", "Jaipur International Airport", 26.82, 75.8],
  LKO: [
    "Lucknow",
    "Chaudhary Charan Singh International Airport",
    26.76,
    80.89,
  ],
  IXC: [
    "Chandigarh",
    "Shaheed Bhagat Singh International Airport",
    30.67,
    76.79,
  ],
  GAU: [
    "Guwahati",
    "Lokpriya Gopinath Bordoloi International Airport",
    26.1,
    91.59,
  ],
  IXB: ["Bagdogra", "Bagdogra Airport", 26.68, 88.33],
  PAT: ["Patna", "Jay Prakash Narayan Airport", 25.59, 85.09],
  IDR: ["Indore", "Devi Ahilya Bai Holkar Airport", 22.72, 75.8],
  BBI: ["Bhubaneswar", "Biju Patnaik International Airport", 20.25, 85.82],
  VNS: ["Varanasi", "Lal Bahadur Shastri International Airport", 25.45, 82.86],
  TRV: ["Thiruvananthapuram", "Trivandrum International Airport", 8.48, 76.92],
  SXR: ["Srinagar", "Sheikh ul-Alam International Airport", 33.99, 74.77],
  VTZ: ["Visakhapatnam", "Visakhapatnam Airport", 17.72, 83.22],
  CJB: ["Coimbatore", "Coimbatore International Airport", 11.03, 77.04],
  ATQ: ["Amritsar", "Sri Guru Ram Dass Jee International Airport", 31.71, 74.8],
  IXE: ["Mangaluru", "Mangaluru International Airport", 12.96, 74.89],
} as const;
export const codes = Object.keys(cities);
export const city = (code: string) => cities[code as keyof typeof cities];
export const zone = "Asia/Kolkata";
export const clock = (s: string) =>
  new Date(s).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
  });
export const duration = (m: number) =>
  Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
