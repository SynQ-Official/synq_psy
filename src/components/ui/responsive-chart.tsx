"use client";

import type { ComponentProps } from "react";
import { ResponsiveContainer } from "recharts";

/**
 * `ResponsiveContainer` that starts from a positive size. Recharts begins at -1 × -1 until the first measurement, and
 * logs "The width(-1) and height(-1) of chart should be greater than 0" on every chart for that first frame. `minWidth`
 * lets a chart shrink inside a flex or grid parent instead of holding it open.
 */
export function ResponsiveChart(props: ComponentProps<typeof ResponsiveContainer>) {
  return <ResponsiveContainer initialDimension={{ width: 320, height: 200 }} minWidth={0} {...props} />;
}
