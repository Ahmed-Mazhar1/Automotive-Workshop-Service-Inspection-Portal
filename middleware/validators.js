export const BRANDS = ['Toyota', 'Hyundai', 'Kia', 'Nissan', 'Chevrolet', 'Renault', 'MG', 'BMW', 'Mercedes', 'Chery'];
export const SLOT_TIMES = ['09:00', '11:00', '13:00', '15:00'];
export const SLOT_CAPACITY = 2;
export const isOilChange = (service) => /oil change/i.test(service.name);

export function cairoNow() {
  // "YYYY-MM-DD HH:MM" in Cairo local time
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date());
}

export function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}

export const isFriday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay() === 5;
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const within = (v, max) => v.length >= 1 && v.length <= max;

export function validateBooking(body = {}, service) {
  const errors = {};
  const today = cairoNow().slice(0, 10);
  const data = {
    service_id: service?.id,
    slot_date: body.slot_date,
    slot_time: body.slot_time,
    car_brand: text(body.car_brand),
    car_model: text(body.car_model),
    car_year: body.car_year,
    issue_description: text(body.issue_description),
    contact_mobile: text(body.contact_mobile),
    contact_email: text(body.contact_email),
    mileage_km: null,
    last_oil_change_date: null,
  };

  if (!service) errors.service_id = 'Choose an existing service.';
  if (!isDate(data.slot_date)) errors.slot_date = 'Enter a valid date.';
  else if (isFriday(data.slot_date)) errors.slot_date = 'The workshop is closed on Friday.';
  if (!SLOT_TIMES.includes(data.slot_time)) errors.slot_time = 'Choose an available time.';
  else if (!errors.slot_date && `${data.slot_date} ${data.slot_time}` <= cairoNow())
    errors.slot_date = 'The slot must be in the future.';
  if (!BRANDS.includes(data.car_brand)) errors.car_brand = 'Unsupported brand.';
  if (!within(data.car_model, 50)) errors.car_model = 'Model is required (max 50 characters).';
  const year = data.car_year;
  if (!Number.isInteger(year) || year < 1980 || year > Number(today.slice(0, 4)))
    errors.car_year = 'Year must be between 1980 and the current year.';
  if (!within(data.issue_description, 1000)) errors.issue_description = 'Description is required (max 1000 characters).';
  if (!/^01[0125]\d{8}$/.test(data.contact_mobile)) errors.contact_mobile = 'Enter a valid Egyptian mobile number.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact_email)) errors.contact_email = 'Enter a valid email.';

  if (service && isOilChange(service)) {
    const km = body.mileage_km;
    if (!Number.isInteger(km) || km < 0 || km > 1000000) errors.mileage_km = 'Mileage must be 0 to 1,000,000 km.';
    else data.mileage_km = km;
    const last = body.last_oil_change_date;
    if (last) {
      if (!isDate(last) || last > today || Number(last.slice(0, 4)) < year)
        errors.last_oil_change_date = 'Date cannot be in the future or before the model year.';
      else data.last_oil_change_date = last;
    }
  }
  return { errors, data };
}

export function validateRegistration(body = {}) {
  const errors = {};
  const data = {
    full_name: text(body.full_name),
    email: text(body.email).toLowerCase(),
    password: typeof body.password === 'string' ? body.password : '',
  };
  if (!within(data.full_name, 100)) errors.full_name = 'Name is required (max 100 characters).';
  if (data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'Enter a valid email.';
  if (data.password.length < 8 || data.password.length > 100) errors.password = 'Password must be 8 to 100 characters.';
  return { errors, data };
}
