import TripCard from "@/components/TripCard";
import { trips } from "@/data/trips"; 

export default function Home() {
  return (
    <main className="min-h-screen bg-white p-8 text-slate-900">
      <h1 className="mb-8 text-4xl font-bold">
        Popular Treks
      </h1>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {trips.map((trip) => (
          <TripCard
            key={trip.id}
            trip={trip}
          />
        ))}
      </div>
    </main>
  );
}