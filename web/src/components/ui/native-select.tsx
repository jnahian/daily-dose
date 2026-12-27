import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronsUpDownIcon } from "lucide-react"

type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
  size?: "sm" | "default"
}

function NativeSelect({
  className,
  size = "default",
  ...props
}: NativeSelectProps) {
  return (
    <div
      className={cn(
        "group/native-select relative w-fit has-[select:disabled]:text-disabled-foreground",
        className
      )}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className="squircle rounded-(--radius-control) bg-background shadow-(--elevation-input) transition-[box-shadow,background-color] duration-100 hover:bg-muted dark:bg-card dark:hover:bg-accent h-[1.875rem] w-full min-w-0 appearance-none py-1 pr-8 pl-3 text-sm outline-none select-none focus-visible:shadow-(--elevation-input-focus) aria-invalid:shadow-(--elevation-input-error) aria-invalid:focus-visible:shadow-(--elevation-input-error-focus) disabled:pointer-events-none disabled:bg-muted data-[size=sm]:h-7"
        {...props}
      />
      <ChevronsUpDownIcon className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground select-none" aria-hidden="true" data-slot="native-select-icon" />
    </div>
  )
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  )
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  )
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption }
