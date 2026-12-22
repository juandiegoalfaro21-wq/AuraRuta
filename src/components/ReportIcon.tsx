import {
  AlertOctagon,
  Ban,
  Bike,
  Camera,
  Car,
  CarFront,
  CircleDot,
  Footprints,
  Fuel,
  HardHat,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import type { ReportType, VehicleMode } from '../types/auraruta';

export function ReportGlyph({
  type,
  className = 'w-5 h-5',
}: {
  type: ReportType;
  className?: string;
}) {
  switch (type) {
    case 'police':
      return <ShieldAlert className={className} strokeWidth={2.2} />;
    case 'radar':
      return <Camera className={className} strokeWidth={2.2} />;
    case 'traffic':
      return <CarFront className={className} strokeWidth={2.2} />;
    case 'accident':
      return <TriangleAlert className={className} strokeWidth={2.2} />;
    case 'pothole':
      return <CircleDot className={className} strokeWidth={2.2} />;
    case 'roadwork':
      return <HardHat className={className} strokeWidth={2.2} />;
    case 'closed':
      return <Ban className={className} strokeWidth={2.2} />;
    case 'hazard':
      return <AlertOctagon className={className} strokeWidth={2.2} />;
    case 'stopped_vehicle':
      return <Car className={className} strokeWidth={2.2} />;
    case 'fuel':
      return <Fuel className={className} strokeWidth={2.2} />;
  }
}

export function VehicleGlyph({
  mode,
  className = 'w-4 h-4',
}: {
  mode: VehicleMode;
  className?: string;
}) {
  switch (mode) {
    case 'auto':
      return <Car className={className} strokeWidth={2.1} />;
    case 'moto':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="5.5" cy="17.5" r="3.5" />
          <circle cx="18.5" cy="17.5" r="3.5" />
          <path d="M15 6h2.5l1 5.5" />
          <path d="M8.5 17.5H14l2.5-6h-5l-2 4" />
          <path d="M12 11.5L10.5 8H8" />
        </svg>
      );
    case 'bici':
      return <Bike className={className} strokeWidth={2.1} />;
    case 'pie':
      return <Footprints className={className} strokeWidth={2.1} />;
  }
}
