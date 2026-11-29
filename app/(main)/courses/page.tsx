import { GraduationCap } from "lucide-react";

import { getCourses, getUserProgress } from "@/db/queries";

import { List } from "./list";

const CoursesPage = async () => {
  const coursesData = getCourses();
  const userProgressData = getUserProgress();

  const [
    courses,
    userProgress,
  ] = await Promise.all([
    coursesData,
    userProgressData,
  ]);

  return (
    <div className="h-full max-w-[940px] mx-auto space-y-6">
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-x-3.5">
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-700">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Language Courses
            </h1>
            <p className="text-sm text-slate-500">
              Choose your active language track to unlock adaptive lessons and spaced vocabulary revision.
            </p>
          </div>
        </div>
        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
          {courses.length} {courses.length === 1 ? "course" : "courses"} available
        </span>
      </div>

      <List
        courses={courses}
        activeCourseId={userProgress?.activeCourseId}
      />
    </div>
  );
};

export default CoursesPage;
