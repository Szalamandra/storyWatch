// The address under a stop's title, and the districts and ends of a planned walk. A stop of the app has its
// address in the list of places that comes with the app (public/catalogue/places.json). Any other place gets the
// nearest house of the address list, if one is within 60 m, as "near" it. Nothing is asked online, and only
// coordinates are ever stored: the address is worked out each time it is shown.
import { useEffect, useState } from 'react';
import { districtOf, NEAR_HOUSE_M, nearestHouse, readAllHouses } from '../formats/address.js';
import { loadAddresses } from './addressList.js';
import { loadPlaces } from './places.js';

let reading = null;

/** Every house of the address list (about 4 MB), read once, the first time a place needs it. */
export function loadHouses() {
  reading ??= readAllHouses(loadAddresses).then((houses) => {
    if (!houses.length) reading = null; // nothing could be read: the next place tries again
    return houses;
  });
  return reading;
}

/** { street, number, near: true, district } of the house nearest to `coordinates`, or null if none is close. */
export async function addressNear(coordinates, houses = loadHouses) {
  const house = nearestHouse(await houses(), coordinates, NEAR_HOUSE_M);
  return house && { street: house.name, number: house.number, near: true, district: districtOf(house.postcode) };
}

/**
 * The address of a stop, { street, number, near, district }: of the place of the app with its ID, or else
 * near its position. `street` is missing for a place of the app that has no house close by; null when
 * nothing is known. A place of the app may also have `place`, { en, hu }, where it is in words, and
 * `guess`: its pin stands in the middle of the street ('street') or where it probably is ('place').
 */
export async function addressOf(stop, { places = loadPlaces, houses = loadHouses } = {}) {
  const place = (await places()).find(({ id }) => id === stop.id);
  if (place) {
    return {
      street: place.street,
      number: place.number,
      near: Boolean(place.near),
      district: place.district ?? null,
      ...(place.place && { place: place.place }),
      ...(place.guess && { guess: place.guess }),
    };
  }
  return addressNear(stop.location.coordinates, houses);
}

/** The address of `stop` for showing, or null while it is looked up and when none is known. */
export function useStopAddress(stop) {
  const [found, setFound] = useState({ key: null, address: null });
  const [lng, lat] = stop.location.coordinates;
  const key = `${stop.id} ${lng} ${lat}`;
  useEffect(() => {
    let current = true;
    addressOf({ id: stop.id, location: { coordinates: [lng, lat] } })
      .then((address) => current && setFound({ key, address }))
      .catch((error) => console.warn('The address cannot be looked up.', error));
    return () => {
      current = false;
    };
  }, [key, stop.id, lng, lat]);
  return found.key === key ? found.address : null;
}

/** "Attila út 11", or null without a street. */
export const streetAndNumber = (address) => (address?.street ? `${address.street} ${address.number}`.trim() : null);

/**
 * Where a place is, for showing: its own address, or else its place in words, or else the house it is
 * near. `address` from addressOf(), or an entry of the Places screen; `text` the texts of `language`.
 */
export function whereIs(address, text, language) {
  const street = streetAndNumber(address);
  if (street && !address.near) return street;
  if (address?.place) return address.place[language] ?? Object.values(address.place)[0];
  return street && text.nearAddress(street);
}
