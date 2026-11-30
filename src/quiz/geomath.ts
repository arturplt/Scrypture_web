/** Great-circle distance in kilometres (haversine), between two points given as latitude and longitude in degrees. Works across the 180th meridian. */
export function distKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088, rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
/** A smooth score for a pin: 1000 on the spot, falling off with distance (halved about every 0.7 x tolerance). */
export const pinScore = (km: number, tolKm: number) => Math.round(1000 * Math.exp(-km / tolKm));
/** Longitude brought into -180..180 (a tap on a copy of the map beyond the edge). */
export const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
