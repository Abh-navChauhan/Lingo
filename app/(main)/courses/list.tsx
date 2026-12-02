"use client";

import Image from "next/image";
import { toast } from "sonner";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, RefreshCw } from "lucide-react";

import { courses, userProgress } from "@/db/schema";
import { upsertUserProgress } from "@/actions/user-progress";
import { Button } from "@/components/ui/button";

import { Card } from "./card";

type Props = {
  courses: typeof courses.$inferSelect[];
  activeCourseId?: typeof userProgress.$inferSelect.activeCourseId;
};

export const List = ({ courses, activeCourseId }: Props) => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const onClick = (id: number) => {
    if (pending) return;

    if (id === activeCourseId) {
      return router.push("/learn");
    }

    startTransition(() => {
      upsertUserProgress(id)
        .catch(() => toast.error("Something went wrong."));
    });
  };

  const onRetry = () => {
    if (pending) return;
    startTransition(() => {
      router.refresh();
    });
  };

  if (courses.length === 0) {
    return (
      <div className="mt-6 border border-dashed border-[#163829]/25 rounded-2xl p-8 bg-[#EFE3CE] flex flex-col items-center text-center gap-y-4">
        <div className="relative flex items-center justify-center">
          <Image
            src="/mascot.svg"
            alt="Lingo Mascot"
            height={72}
            width={72}
          />
          <div className="absolute -bottom-1 -right-2 bg-green-600 text-white p-1.5 rounded-full shadow-sm">
            <BookOpen className="h-4 w-4" />
          </div>
        </div>
        <div className="space-y-1.5 max-w-md">
          <h2 className="font-serif text-2xl font-normal text-[#163829] tracking-[-0.01em]">
            No Language Courses Available Yet
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            No courses are currently available in the database. Once the Spanish curriculum has been seeded or published by an administrator, your courses will appear here.
          </p>
        </div>
        <Button
          onClick={onRetry}
          disabled={pending}
          variant="primaryOutline"
          className="gap-x-2"
        >
          <RefreshCw className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} />
          {pending ? "Checking..." : "Check Again"}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {courses.map((course) => (
        <Card
          key={course.id}
          id={course.id}
          title={course.title}
          imageSrc={course.imageSrc}
          onClick={onClick}
          disabled={pending}
          active={course.id === activeCourseId}
        />
      ))}
    </div>
  );
};
