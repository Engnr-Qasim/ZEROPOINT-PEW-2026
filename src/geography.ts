export type Place = { id: string; name: string; country: string; coordinates: [number, number] }

export const places: Place[] = [
  { id: 'peshawar', name: 'Peshawar', country: 'Pakistan', coordinates: [71.52, 34.02] },
  { id: 'seoul', name: 'Seoul', country: 'South Korea', coordinates: [126.98, 37.57] },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', coordinates: [103.82, 1.35] },
  { id: 'london', name: 'London', country: 'United Kingdom', coordinates: [-.13, 51.51] },
  { id: 'noakhali', name: 'Noakhali', country: 'Bangladesh', coordinates: [91.10, 22.87] },
  { id: 'rosario', name: 'Rosario', country: 'Argentina', coordinates: [-60.65, -32.95] },
  { id: 'santiago', name: 'Santiago', country: 'Chile', coordinates: [-70.67, -33.45] },
  { id: 'manta', name: 'Manta', country: 'Ecuador', coordinates: [-80.71, -.95] },
  { id: 'toronto', name: 'Toronto', country: 'Canada', coordinates: [-79.38, 43.65] },
  { id: 'new-york', name: 'New York City', country: 'United States', coordinates: [-74, 40.71] },
  { id: 'austin', name: 'Austin', country: 'United States', coordinates: [-97.74, 30.27] },
  { id: 'mexico-city', name: 'Mexico City', country: 'Mexico', coordinates: [-99.13, 19.43] },
  { id: 'san-salvador', name: 'San Salvador', country: 'El Salvador', coordinates: [-89.19, 13.69] },
  { id: 'san-francisco', name: 'San Francisco', country: 'United States', coordinates: [-122.42, 37.77] },
]
