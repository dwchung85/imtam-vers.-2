export type MapArea = { north: number; south: number; east: number; west: number };

export function inMapArea(house: { lat?: number; lng?: number }, area: MapArea | null) {
  if (!area) return true;
  const { lat, lng } = house;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return lat >= area.south && lat <= area.north &&
    (area.west <= area.east ? lng >= area.west && lng <= area.east : lng >= area.west || lng <= area.east);
}

export type RegistrationValues = {
  title: string; description: string; location: string; pricePerVisit: number;
  maxGuests: number; rooms: number; bathrooms: number; area: number;
  availableDates: string[]; availableTimeSlots: string[]; uploadedImages: string[];
};
export function registrationError(step: number, values: RegistrationValues): "basic" | "location" | "dates" | "times" | "description" | "photos" | null {
  if (step === 1 && (!values.title.trim() || !Number.isFinite(values.pricePerVisit) || values.pricePerVisit < 1000 ||
    [values.maxGuests, values.rooms, values.bathrooms, values.area].some(n => !Number.isFinite(n) || n < 1))) return "basic";
  if (step === 2) {
    if (!values.location.trim()) return "location";
    if (!values.availableDates.length) return "dates";
    if (!values.availableTimeSlots.length) return "times";
  }
  if (step === 3) {
    if (!values.description.trim()) return "description";
    if (!values.uploadedImages.length) return "photos";
  }
  return null;
}