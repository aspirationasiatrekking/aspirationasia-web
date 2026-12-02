import type { Trip } from "@/types/trip";

type TripCardProps = {
  trip: Trip;
};

export default function TripCard({
  trip,
}: TripCardProps) {
  return (
    <article className="rounded-xl border border-slate-200 p-6 shadow-sm">
      <h2 className="text-xl font-bold">
        {trip.name}
      </h2>

      <p className="mt-2 text-slate-600">
        {trip.duration} days
      </p>

      <p className="mt-4 text-2xl font-bold text-blue-700">
        ${trip.price}
      </p>
    </article>
  );
}