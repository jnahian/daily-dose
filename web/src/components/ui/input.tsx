import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "squircle h-[1.875rem] w-full min-w-0 rounded-(--radius-control) bg-background px-3 py-1 text-[1rem] shadow-(--elevation-input) transition-[box-shadow,background-color] duration-100 outline-none file:mr-2 file:inline-flex file:h-5 file:rounded-full file:border-0 file:bg-secondary file:px-2 file:text-xs file:font-medium file:text-foreground placeholder:text-placeholder hover:bg-muted focus-visible:bg-background focus-visible:shadow-(--elevation-input-focus) disabled:pointer-events-none disabled:bg-muted disabled:text-disabled-foreground aria-invalid:shadow-(--elevation-input-error) aria-invalid:focus-visible:shadow-(--elevation-input-error-focus) md:text-sm dark:bg-card dark:hover:bg-accent dark:focus-visible:bg-card",
        className
      )}
      {...props}
    />
  )
}

export { Input }
