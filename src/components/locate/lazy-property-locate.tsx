"use client";

import dynamic from "next/dynamic";
import { Card, CardContent } from "@/components/ui/card";

const PropertyLocateMap = dynamic(
  () =>
    import("./property-locate-map").then((mod) => mod.PropertyLocateMap),
  {
    ssr: false,
    loading: () => (
      <Card className="border-border/90 bg-white shadow-sm">
        <CardContent className="p-8 text-sm text-muted-foreground">
          Loading interactive map...
        </CardContent>
      </Card>
    ),
  }
);

export function LazyPropertyLocate() {
  return <PropertyLocateMap />;
}
