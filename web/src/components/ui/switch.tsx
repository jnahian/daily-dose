"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Switch as SwitchPrimitive } from "radix-ui"

function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "group/switch peer relative inline-flex h-4 w-8 shrink-0 items-center rounded-full px-[3px] shadow-(--elevation-track) transition-colors duration-100 after:absolute after:-inset-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid aria-invalid:bg-destructive data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-40 data-unchecked:bg-border data-unchecked:hover:bg-secondary-active data-[size=sm]:h-3.5 data-[size=sm]:w-6 data-[size=sm]:px-0.5 dark:data-unchecked:bg-secondary-active",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block h-3 w-4 rounded-full bg-white shadow-(--elevation-knob) transition-[translate,width] duration-250 ease-(--ease-spring) group-active/switch:w-[1.125rem] group-data-[size=sm]/switch:h-2.5 group-data-[size=sm]/switch:w-3 data-checked:translate-x-2.5 data-checked:group-active/switch:translate-x-2 data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-checked:translate-x-2 dark:data-checked:bg-primary-foreground"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
