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
  },
];

export function getTheaterById(id) {
  return THEATERS.find((t) => t.id === id) || THEATERS[0];
}
