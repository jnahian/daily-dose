import * as React from "react"
import { cn } from "@/lib/utils"
import { Checkbox as CheckboxPrimitive } from "radix-ui"
import { CheckIcon, MinusIcon } from "lucide-react"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "group/checkbox peer relative m-px flex size-3.5 shrink-0 items-center justify-center rounded-(--radius-check) bg-card shadow-(--elevation-choice) transition-[background-color,box-shadow] duration-100 ease-(--ease-swift) after:absolute after:-inset-2 data-unchecked:hover:bg-muted outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:bg-neutral disabled:shadow-none aria-invalid:shadow-(--elevation-input-error) data-checked:m-0 data-checked:size-4 data-checked:rounded-[5px] data-checked:bg-primary data-checked:text-primary-foreground data-checked:shadow-(--elevation-choice-checked) data-checked:disabled:bg-disabled data-[state=indeterminate]:m-0 data-[state=indeterminate]:size-4 data-[state=indeterminate]:rounded-[5px] data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:shadow-(--elevation-choice-checked)",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current [&>svg]:size-3 [&>svg]:stroke-3"
      >
        <CheckIcon className="group-data-[state=indeterminate]/checkbox:hidden" />
        <MinusIcon className="hidden group-data-[state=indeterminate]/checkbox:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
