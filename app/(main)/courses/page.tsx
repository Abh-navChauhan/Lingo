import { getCourses, getUserProgress } from "@/db/queries";

import { List } from "./list";

const CoursesPage = async () => {
  const [courses, userProgress] = await Promise.all([
    getCourses(),
    getUserProgress(),
  ]);

  return (
    <div className="max-w-[820px] mx-auto space-y-8 pb-12">
      <header className="space-y-1.5">
        <p className="text-sm font-medium text-black/65">Catalogue</p>
        <h1 className="font-serif text-[36px] sm:text-[44px] font-normal text-[#163829] tracking-[-0.015em] leading-[1.08]">
          Language courses
        </h1>
        <p className="text-sm text-black/70 max-w-lg">
          Choose your active course to unlock adaptive lessons and spaced vocabulary review.
        </p>
      </header>

      <List
        courses={courses}
        activeCourseId={userProgress?.activeCourseId}
      />
    </div>
  );
};

export default CoursesPage;
