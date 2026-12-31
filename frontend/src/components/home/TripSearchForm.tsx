import {
  Search,
} from "lucide-react";

export default function TripSearchForm() {
  return (
    <form
      action="/trips"
      method="GET"
      className="mx-auto grid w-full max-w-[800px] gap-2 rounded-2xl bg-white p-2 text-primary shadow-lg md:grid-cols-[1fr_auto] md:items-center md:rounded-full"
    >
      {/* Trip search */}
      <div className="flex min-w-0 items-center gap-3 px-4">
        <Search size={18} className="shrink-0" />

        <input
          type="search"
          name="query"
          aria-label="Search trips"
          placeholder="Search Trekking, Tour or Expedition"
          className="min-w-0 w-full bg-transparent py-3 text-sm outline-none placeholder:text-gray-500"
        />
      </div>

      {/* Search button */}
      <button
        type="submit"
        className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary"
      >
        <Search size={17} />
        Search
      </button>
    </form>
  );
}