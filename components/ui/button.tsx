import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-bold ring-offset-background transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 tracking-wide",
  {
    variants: {
      variant: {
        locked: "bg-slate-200 text-slate-500 hover:bg-slate-200/90 border-slate-300 border-b-4",
        default: "bg-white text-slate-700 border-slate-200 border border-b-2 hover:bg-slate-50 active:translate-y-[1px] shadow-xs",
        primary: "bg-sky-500 text-white hover:bg-sky-600 border-sky-600 border-b-4 active:border-b-2 active:translate-y-[1px]",
        primaryOutline: "bg-white text-sky-600 border border-sky-200 hover:bg-sky-50",
        secondary: "bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-700 border-b-4 active:border-b-2 active:translate-y-[1px]",
        secondaryOutline: "bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50",
        danger: "bg-rose-500 text-white hover:bg-rose-600 border-rose-600 border-b-4 active:border-b-2 active:translate-y-[1px]",
        dangerOutline: "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50",
        super: "bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-700 border-b-4 active:border-b-2 active:translate-y-[1px]",
        superOutline: "bg-white text-indigo-600 border border-indigo-200 hover:bg-indigo-50",
        ghost: "bg-transparent text-slate-600 border-transparent border-0 hover:bg-slate-100 hover:text-slate-900",
        sidebar: "bg-transparent text-slate-600 border border-transparent hover:bg-slate-100/90 hover:text-slate-900",
        sidebarOutline: "bg-emerald-50 text-emerald-700 border-emerald-200 border hover:bg-emerald-100/70 font-extrabold shadow-xs"
      },
      size: {
        default: "h-11 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-12 px-8",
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
