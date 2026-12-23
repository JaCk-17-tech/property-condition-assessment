"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  APIProvider,
  Map,
  Marker,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Loader2,
  MapPin,
  Mountain,
  Search,
} from "lucide-react";
import { z } from "zod";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };

const locateSchema = z.object({
  title: z.string().trim().min(2, "Enter a short assessment title."),
  addressInput: z.string().trim().min(3, "Search or enter a property address."),
  formattedAddress: z.string().trim().min(3, "Confirm a located address first."),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevationMeters: z.number().nullable(),
  streetViewAvailable: z.boolean(),
});

interface LocatedProperty {
  addressInput: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  elevationMeters: number | null;
  streetViewAvailable: boolean;
}

function LocateWorkspace() {
  const router = useRouter();
  const placesLib = useMapsLibrary("places");
  const geocodingLib = useMapsLibrary("geocoding");
  const elevationLib = useMapsLibrary("elevation");
  const streetViewLib = useMapsLibrary("streetView");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const streetViewRef = useRef<HTMLDivElement | null>(null);

  const [title, setTitle] = useState("");
  const [query, setQuery] = useState("");
  const [located, setLocated] = useState<LocatedProperty | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enrichLocation = useCallback(
    async (
      lat: number,
      lng: number,
      formattedAddress: string,
      addressInput: string
    ) => {
      let elevationMeters: number | null = null;
      let streetViewAvailable = false;

      if (elevationLib) {
        try {
          const elevator = new elevationLib.ElevationService();
          const elevRes = await elevator.getElevationForLocations({
            locations: [{ lat, lng }],
          });
          if (elevRes.results?.[0]) {
            elevationMeters = Number(elevRes.results[0].elevation.toFixed(1));
          }
        } catch {
          // Elevation is supplemental context; continue if unavailable.
        }
      }

      if (streetViewLib) {
        try {
          const svService = new streetViewLib.StreetViewService();
          const svRes = await svService.getPanorama({
            location: { lat, lng },
            radius: 50,
          });
          streetViewAvailable = Boolean(svRes.data?.location?.latLng);
        } catch {
          streetViewAvailable = false;
        }
      }

      setLocated({
        addressInput,
        formattedAddress,
        lat,
        lng,
        elevationMeters,
        streetViewAvailable,
      });

      setTitle((prev) => (prev.trim() ? prev : formattedAddress.split(",")[0] ?? ""));
    },
    [elevationLib, streetViewLib]
  );

  // Wire Google Places Autocomplete to the address search input.
  useEffect(() => {
    if (!placesLib || !inputRef.current) return;

    const autocomplete = new placesLib.Autocomplete(inputRef.current, {
      fields: ["formatted_address", "geometry", "name"],
    });

    const listener = autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      const loc = place.geometry?.location;
      if (!loc) {
        setError("Select a suggested address or click Locate to geocode.");
        return;
      }
      const formatted = place.formatted_address || place.name || query;
      setQuery(formatted);
      setError(null);
      void enrichLocation(loc.lat(), loc.lng(), formatted, formatted);
    });

    return () => {
      listener.remove();
    };
  }, [placesLib, enrichLocation, query]);

  // Render Street View panorama whenever a located point has Street View coverage.
  useEffect(() => {
    if (
      !streetViewLib ||
      !streetViewRef.current ||
      !located ||
      !located.streetViewAvailable
    ) {
      return;
    }

    new streetViewLib.StreetViewPanorama(streetViewRef.current, {
      position: { lat: located.lat, lng: located.lng },
      pov: { heading: 0, pitch: 0 },
      zoom: 1,
      addressControl: false,
      fullscreenControl: false,
    });
  }, [streetViewLib, located]);

  async function handleGeocodeSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!query.trim()) {
      setError("Enter a property address to locate.");
      return;
    }
    if (!geocodingLib) {
      setError("Google Geocoding library is still loading. Try again.");
      return;
    }

    setLocating(true);
    setError(null);
    try {
      const geocoder = new geocodingLib.Geocoder();
      const res = await geocoder.geocode({ address: query.trim() });
      const first = res.results?.[0];
      if (!first?.geometry?.location) {
        setError("No matching address found. Try adding city or postal code.");
        return;
      }
      const loc = first.geometry.location;
      const formatted = first.formatted_address;
      setQuery(formatted);
      await enrichLocation(loc.lat(), loc.lng(), formatted, query.trim());
    } catch {
      setError("Unable to geocode that address. Check your query or Maps key.");
    } finally {
      setLocating(false);
    }
  }

  async function handleMarkerDragEnd(e: google.maps.MapMouseEvent) {
    if (!e.latLng) return;
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();

    let formatted = located?.formattedAddress ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    if (geocodingLib) {
      try {
        const geocoder = new geocodingLib.Geocoder();
        const res = await geocoder.geocode({ location: { lat, lng } });
        if (res.results?.[0]?.formatted_address) {
          formatted = res.results[0].formatted_address;
        }
      } catch {
        // Keep previous label if reverse geocode fails.
      }
    }

    setQuery(formatted);
    await enrichLocation(lat, lng, formatted, query || formatted);
  }

  async function handleConfirmCreate() {
    if (!located) {
      setError("Locate and confirm a property address first.");
      return;
    }

    const parsed = locateSchema.safeParse({
      title,
      addressInput: located.addressInput,
      formattedAddress: located.formattedAddress,
      latitude: located.lat,
      longitude: located.lng,
      elevationMeters: located.elevationMeters,
      streetViewAvailable: located.streetViewAvailable,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid location details.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login?next=/assessments/new");
        return;
      }

      const { data: created, error: insertError } = await supabase
        .from("assessments")
        .insert({
          user_id: user.id,
          title: parsed.data.title,
          address_input: parsed.data.addressInput,
          formatted_address: parsed.data.formattedAddress,
          latitude: parsed.data.latitude,
          longitude: parsed.data.longitude,
          elevation_meters: parsed.data.elevationMeters,
          street_view_available: parsed.data.streetViewAvailable,
          status: "draft",
        })
        .select("id")
        .single();

      if (insertError || !created) {
        setError(insertError?.message ?? "Failed to create assessment.");
        return;
      }

      // Record map-derived location provenance in the append-only audit log.
      await supabase.from("assessment_audit_log").insert({
        assessment_id: created.id,
        user_id: user.id,
        record_type: "ai_suggestion",
        field_key: "property_location",
        new_value: `${parsed.data.formattedAddress} (${parsed.data.latitude.toFixed(5)}, ${parsed.data.longitude.toFixed(5)})`,
        confidence: 1,
        source_type: "map_derived",
      });

      router.push(`/assessments/${created.id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save assessment."
      );
    } finally {
      setSaving(false);
    }
  }

  const mapCenter = located
    ? { lat: located.lat, lng: located.lng }
    : DEFAULT_CENTER;

  return (
    <div className="space-y-6">
      <Card className="border-border/90 bg-white shadow-sm">
        <CardHeader className="gap-2 p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
            Step 01 · Locate Property
          </p>
          <CardTitle className="text-2xl font-semibold text-primary sm:text-3xl">
            Search and confirm the property address
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground">
            Use address autocomplete or search, then drag the pin if needed to
            confirm the exact structure.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 px-6 pb-6 pt-0">
          <form
            onSubmit={handleGeocodeSearch}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter street address, city, or landmark..."
                aria-label="Property address search"
                className="min-h-11 w-full rounded-full border border-input bg-white pl-10 pr-4 text-sm text-primary placeholder:text-muted-foreground focus:border-[var(--gold)] focus:outline-none focus:ring-2 focus:ring-[var(--gold)]/20"
              />
            </div>
            <Button
              type="submit"
              disabled={locating}
              className="min-h-11 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              {locating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Locating...
                </>
              ) : (
                "Locate"
              )}
            </Button>
          </form>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Interactive Map */}
            <div className="overflow-hidden rounded-xl border border-border bg-secondary">
              <div className="h-72 w-full sm:h-80">
                <Map
                  center={mapCenter}
                  zoom={located ? 18 : 11}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                >
                  {located ? (
                    <Marker
                      position={{ lat: located.lat, lng: located.lng }}
                      draggable
                      onDragEnd={handleMarkerDragEnd}
                    />
                  ) : null}
                </Map>
              </div>
            </div>

            {/* Street View Panel */}
            <div className="overflow-hidden rounded-xl border border-border bg-secondary">
              {!located ? (
                <div className="flex h-72 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground sm:h-80">
                  <Compass className="h-6 w-6 text-[var(--gold)]" />
                  <p>Locate an address to check Street View coverage.</p>
                </div>
              ) : located.streetViewAvailable ? (
                <div ref={streetViewRef} className="h-72 w-full sm:h-80" />
              ) : (
                <div className="flex h-72 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground sm:h-80">
                  <AlertCircle className="h-6 w-6 text-amber-700" />
                  <p className="font-semibold text-primary">
                    No Street View available for this location
                  </p>
                  <p className="max-w-xs text-xs">
                    You can still confirm the map pin and upload your own site
                    photos in the next step.
                  </p>
                </div>
              )}
            </div>
          </div>

          {located ? (
            <div className="space-y-4 rounded-xl border border-border bg-[#faf7f2] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <MapPin className="h-4 w-4 text-[var(--gold)]" />
                  <span>{located.formattedAddress}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100">
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                    {located.lat.toFixed(5)}, {located.lng.toFixed(5)}
                  </Badge>
                  {located.elevationMeters !== null ? (
                    <Badge
                      variant="outline"
                      className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-primary"
                    >
                      <Mountain className="mr-1 h-3.5 w-3.5 text-[var(--gold)]" />
                      {located.elevationMeters} m elev.
                    </Badge>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <label
                    htmlFor="assessment-title"
                    className="text-xs font-semibold uppercase tracking-wide text-primary"
                  >
                    Assessment Title
                  </label>
                  <input
                    id="assessment-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., 1420 Oakridge Ave"
                    className="min-h-11 w-full rounded-xl border border-input bg-white px-3.5 py-2 text-sm text-primary focus:border-[var(--gold)] focus:outline-none focus:ring-2 focus:ring-[var(--gold)]/20"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleConfirmCreate}
                  disabled={saving}
                  className="min-h-11 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Confirm Location & Create Assessment"
                  )}
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export function PropertyLocateMap() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY?.trim();

  if (!apiKey) {
    return (
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="flex items-start gap-3 p-6 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Google Maps browser key is not configured.
            </p>
            <p className="mt-1 text-xs">
              Add <code>NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY</code> to{" "}
              <code>.env.local</code> (and Vercel Environment Variables) to
              enable address search and map confirmation.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={["places"]}>
      <LocateWorkspace />
    </APIProvider>
  );
}
