import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-bold ring-offset-background transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#163829]/40 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        locked: "bg-[#D8C5A5] text-black/45 border border-[#163829]/15",
        default: "bg-[#EFE3CE] text-black border border-[#163829]/25 hover:bg-[#163829]/10 hover:border-[#163829]/40 shadow-[0_1px_2px_rgba(0,0,0,0.04)] active:translate-y-[0.5px]",
        primary: "bg-[#163829] text-[#E6D5B8] hover:bg-[#1E4B37] shadow-sm active:translate-y-[0.5px]",
        primaryOutline: "bg-[#EFE3CE] text-black border border-[#163829]/30 hover:bg-[#163829]/10",
        secondary: "bg-[#163829] text-[#E6D5B8] hover:bg-[#1E4B37] shadow-sm active:translate-y-[0.5px]",
        secondaryOutline: "bg-[#EFE3CE] text-[#163829] border border-[#163829]/35 hover:bg-[#163829]/10",
        danger: "bg-rose-700 text-white hover:bg-rose-800 shadow-sm active:translate-y-[0.5px]",
        dangerOutline: "bg-[#EFE3CE] text-rose-700 border border-rose-300 hover:bg-rose-50",
        super: "bg-[#163829] text-[#E6D5B8] hover:bg-[#1E4B37] shadow-sm active:translate-y-[0.5px]",
        superOutline: "bg-[#EFE3CE] text-black border border-[#163829]/30 hover:bg-[#163829]/10",
        ghost: "bg-transparent text-black/75 border-transparent hover:bg-[#163829]/10 hover:text-black",
        sidebar: "bg-transparent text-[#E6D5B8]/80 border border-transparent hover:bg-[#E6D5B8]/10 hover:text-[#E6D5B8] font-semibold",
        sidebarOutline: "bg-[#E6D5B8] text-[#163829] border border-[#E6D5B8] hover:bg-[#E6D5B8]/90 font-bold"
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 px-3.5 text-xs",
        lg: "h-12 px-7 text-base",
        icon: "h-10 w-10",
        rounded: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
