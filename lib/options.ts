// Every choice shown in a filter or a form comes from here, so they always match.
// The kinds of listings themselves are in lib/kinds.ts.
export const cuisines = ["Filipino", "Lechon", "Barbecue", "Seafood", "Cafe", "Bakery", "Japanese", "Korean", "Chinese", "Italian", "American", "Indian", "Vegetarian", "Halal", "Desserts"];
export const services = ["Dine-in", "Takeout", "Delivery"];
export const stayTypes = ["Dorm", "Bedspace", "Room", "Studio", "Apartment", "House"];
export const includes = ["Water", "Electricity", "Wi-Fi", "Aircon", "Kitchen", "Laundry", "Parking", "Own bathroom"];
export const jobTypes = ["Full-time", "Part-time", "Contract", "Internship", "One-time"];
export const setups = ["On site", "Hybrid", "Remote"];
export const reportReasons = ["Scam or asks for money upfront", "Fake or misleading listing", "Already taken or closed", "Harassment", "Spam", "Something else"];

// Street notes are about places, never about people.
export const noteKinds: Record<string, { label: string; good: boolean; icon: string }> = {
  flood: { label: "Floods here", good: false, icon: "M3 9c3-3 6 3 9 0s6-3 9 0M3 16c3-3 6 3 9 0s6-3 9 0" },
  dark: { label: "Dark at night", good: false, icon: "M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z" },
  noise: { label: "Noisy", good: false, icon: "M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6" },
  water: { label: "Weak water supply", good: false, icon: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" },
  power: { label: "Often loses power", good: false, icon: "M13 3 5 14h6l-1 7 8-11h-6z" },
  signal: { label: "Strong phone signal", good: true, icon: "M5 20v-5M10 20v-9M15 20V7M20 20V3" },
  ride: { label: "Easy to get a ride", good: true, icon: "M3 16V7h12l5 5v4zM7 16v3M17 16v3M3 12h17" },
  calm: { label: "Quiet and calm", good: true, icon: "M5 19C5 9 12 5 20 4c0 9-4 15-12 15M4 21c1-5 4-8 8-10" },
  tip: { label: "Local tip", good: true, icon: "M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2z" },
};
