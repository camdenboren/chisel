// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import * as React from "react";
import { cn } from "@/util/utils";
function ScrollArea({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div className={cn("relative overflow-y-auto", className)} {...props}>
      {children}
    </div>
  );
}
export { ScrollArea };
