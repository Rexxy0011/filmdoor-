export const THEATERS = [
  {
    id: "leicester-square",
    name: "FilmDoor Leicester Square",
    shortName: "Leicester Square",
    city: "London",
    address: "24 Leicester Square, London WC2H 7NA",
    formats: ["IMAX Laser", "Dolby Atmos", "Recliner Seating"],
    screens: 8,
    fromPrice: "£12.00",
    slots: [
      { time: "13:30", price: 13.5 },
      { time: "16:45", price: 15.5 },
      { time: "19:30", price: 18.5 },
    ],
  },
  {
    id: "deansgate-manchester",
    name: "FilmDoor Deansgate",
    shortName: "Deansgate",
    city: "Manchester",
    address: "108 Deansgate, Manchester M3 2GQ",
    formats: ["4DX", "Standard Digital", "VIP Lounge"],
    screens: 6,
    fromPrice: "£8.50",
    slots: [
      { time: "13:00", price: 10.0 },
      { time: "16:15", price: 12.5 },
      { time: "19:15", price: 15.0 },
    ],
  },
  {
    id: "lothian-edinburgh",
    name: "FilmDoor Lothian Road",
    shortName: "Lothian Road",
    city: "Edinburgh",
    address: "76 Lothian Road, Edinburgh EH3 9BZ",
    formats: ["Dolby Vision", "Boutique Sofas", "Reserved Seating"],
    screens: 5,
    fromPrice: "£9.00",
    slots: [
      { time: "13:15", price: 10.5 },
      { time: "16:30", price: 13.0 },
      { time: "19:45", price: 15.5 },
    ],
  },
];

export const DEFAULT_THEATER_ID = THEATERS[0].id;

export function getTheaterById(id) {
  return THEATERS.find((t) => t.id === id) || THEATERS[0];
}

export function isValidTheaterId(id) {
  return THEATERS.some((t) => t.id === id);
}

export function resolveShowTheater(show = {}) {
  const theater = getTheaterById(show.theaterId || DEFAULT_THEATER_ID);
  return {
    theaterId: theater.id,
    theaterName: show.theaterName || theater.name,
    theaterShortName: theater.shortName,
    theaterCity: show.theaterCity || theater.city,
    theaterAddress: show.theaterAddress || theater.address,
    screen: show.screen || "Screen 1",
  };
}
