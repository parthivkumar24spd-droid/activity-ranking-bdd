export interface Place {
  id: number;
  name: string;
  admin1?: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

/** One day of upstream weather, in Open-Meteo units. */
export interface DayWeather {
  tmax: number; // °C
  tmin: number; // °C
  precip: number; // mm
  snowfall: number; // cm
  windMax: number; // km/h
  weatherCode: number; // WMO code
  waveHeight: number | null; // m, null = no marine data (inland)
}
