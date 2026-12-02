import inspectionImage from '../assets/services/inspection.svg';
import maintenanceImage from '../assets/services/maintenance.svg';
import diagnosticsImage from '../assets/services/diagnostics.svg';
import oilImage from '../assets/services/oil.svg';
import brakesImage from '../assets/services/brakes.svg';
import batteryImage from '../assets/services/battery.svg';
import tiresImage from '../assets/services/tires.svg';
import alignmentImage from '../assets/services/alignment.svg';
import airConditioningImage from '../assets/services/air-conditioning.svg';
import transmissionImage from '../assets/services/transmission.svg';
import { API_BASE_URL } from '../api/client';

export const BUILT_IN_SERVICE_IMAGES = [
  { id: 'inspection', label: 'General Vehicle Inspection', src: inspectionImage },
  { id: 'maintenance', label: 'Preventive Maintenance', src: maintenanceImage },
  { id: 'diagnostics', label: 'Engine Diagnostics', src: diagnosticsImage },
  { id: 'oil', label: 'Oil and Filter Change', src: oilImage },
  { id: 'brakes', label: 'Brake Inspection and Repair', src: brakesImage },
  { id: 'battery', label: 'Battery Inspection and Replacement', src: batteryImage },
  { id: 'tires', label: 'Tire Inspection and Replacement', src: tiresImage },
  { id: 'alignment', label: 'Wheel Alignment', src: alignmentImage },
  { id: 'air-conditioning', label: 'Air Conditioning Service', src: airConditioningImage },
  { id: 'transmission', label: 'Transmission and Gearbox Service', src: transmissionImage },
] as const;

const builtInImages = new Map<string, string>(BUILT_IN_SERVICE_IMAGES.map((image) => [image.id, image.src]));
const fallbackImages = [
  [/battery|electrical|alternator/, batteryImage],
  [/brake|rotor|pad/, brakesImage],
  [/alignment/, alignmentImage],
  [/wheel|tire|tyre/, tiresImage],
  [/air.?condition|\bac\b|cooling/, airConditioningImage],
  [/transmission|gearbox/, transmissionImage],
  [/oil|filter|fluid/, oilImage],
  [/diagnostic|engine/, diagnosticsImage],
  [/maintenance|preventive|periodic/, maintenanceImage],
] as const;

export function resolveServiceImage(imagePath?: string | null, serviceName = '') {
  if (imagePath?.startsWith('service-images/')) {
    const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
    return `${origin}/uploads/${imagePath}`;
  }
  if (imagePath && builtInImages.has(imagePath)) return builtInImages.get(imagePath)!;
  return fallbackImages.find(([pattern]) => pattern.test(serviceName.toLowerCase()))?.[1] ?? inspectionImage;
}

export const SERVICE_IMAGE_FALLBACK = inspectionImage;
export const SERVICE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
