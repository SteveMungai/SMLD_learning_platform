"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PlayCircle, Headphones, FileText, Video as VideoIcon, ChevronDown, BookOpen } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { AddLessonForm } from "@/components/lessons/AddLessonForm";
import { AddCourseForm } from "@/components/lessons/AddCourseForm";
import EmptyState from "@/components/EmptyState";
import { ManageControls } from "@/components/lessons/ManageControls";
import { formatDay } from "@/lib/noteFiles";

export type LessonSummary = {
  LessonID: string;
  Title: string;
  SequenceOrder: number;
  hasVideo: boolean;
  hasAudio: boolean;
  hasNotes: boolean;
  hasZoom: boolean;
  // Who added the lesson (null for lessons created before this was recorded).
  lecturerName: string | null;
  DateCreated: string; // ISO date the lesson was added
  impact: string; // what deleting it would remove (lecturers and admins only)
};

export type CourseWithLessons = {
  CourseID: string;
  Title: string;
  DateCreated: string; // ISO date the course was added
  impact: string; // what deleting it would remove (lecturers and admins only)
  lessons: LessonSummary[];
};

export type CohortOption = {
  CohortID: string;
  CohortName: string;
  AcademicYear: string;
  courses: CourseWithLessons[];
};

const cardStyle = {
  background: "#ffffff",
  border: "0.5px solid #e5e7eb",
};

function ContentBadge({ active, icon: Icon, label }: { active: boolean; icon: typeof PlayCircle; label: string }) {
  if (!active) return null;
  return (
    <span
      title={label}
      className="inline-flex items-center justify-center w-7 h-7 rounded-full"
      style={{ background: "rgba(224,32,32,0.1)", color: "#E02020" }}
    >
      <Icon size={14} />
    </span>
  );
}

export default function LessonsPageClient({ cohorts, isStaff = false }: { cohorts: CohortOption[]; isStaff?: boolean }) {
  const [selectedCohortId, setSelectedCohortId] = useState(cohorts[0]?.CohortID ?? "");

  const selectedCohort = useMemo(
    () => cohorts.find((c) => c.CohortID === selectedCohortId) ?? cohorts[0],
    [cohorts, selectedCohortId]
  );

  if (!selectedCohort) {
    return (
      <div style={{ background: "#ffffff" }} className="min-h-screen flex flex-col font-sans antialiased">
        <Navbar />
        <main className="flex-1 px-4 sm:px-6 py-16 max-w-3xl mx-auto w-full">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mb-4">Lessons</h1>
          <p className="text-sm" style={{ color: "#6b7280" }}>No lessons are available yet.</p>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div style={{ background: "#ffffff" }} className="min-h-screen flex flex-col font-sans antialiased">
      <Navbar />

      <div className="flex flex-1 max-w-7xl mx-auto w-full">
        <main className="flex-1 min-w-0 px-4 sm:px-6 py-12 sm:py-16">
          <section className="max-w-3xl mb-10">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 mb-4">Lessons</h1>
            <p className="text-[15px] leading-relaxed" style={{ color: "#6b7280" }}>
              Click a lesson to open its video, notes and questions.
            </p>
          </section>

          {/* Cohort selector: only for instructors/admins with more than one cohort*/}
          {isStaff && cohorts.length > 1&& (<div className="mb-10 relative inline-block">
            <select
              value={selectedCohortId}
              onChange={(e) => setSelectedCohortId(e.target.value)}
              aria-label="Cohort"
              style={{ background: "#ffffff", border: "0.5px solid #e5e7eb", color: "#111111" }}
              className="appearance-none rounded-lg pl-4 pr-10 py-2.5 text-sm font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-red-600/20"
            >
              {cohorts.map((cohort) => (
                <option key={cohort.CohortID} value={cohort.CohortID} style={{ background: "#ffffff" }}>
                  {cohort.CohortName} — {cohort.AcademicYear}
                </option>
              ))}
            </select>
            <ChevronDown
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              style={{ color: "#9ca3af" }}
            />
          </div>)}

          {/* Courses + lessons for the selected cohort */}
          <div className="space-y-12">
            {selectedCohort.courses.length === 0 && (
              isStaff ? (
                <EmptyState icon={BookOpen} title="Create the first course" extra={<div className="w-full text-left"><AddCourseForm cohortId={selectedCohort.CohortID} startOpen /></div>}>
                  Lessons live inside a course. Name the course for {selectedCohort.CohortName}, then use <b>Add lesson</b> to start adding lessons.
                </EmptyState>
              ) : (
                <EmptyState icon={BookOpen} title="No lessons yet" actions={[{ href: "/updates", label: "Check updates" }]}>
                  Your lecturer hasn&apos;t added any lessons to {selectedCohort.CohortName} yet. They will appear here when they do.
                </EmptyState>
              )
            )}
            {selectedCohort.courses.map((course) => (
              <section key={course.CourseID}>
                <div className="flex flex-wrap items-end justify-between gap-3 mb-4 pb-2" style={{ borderBottom: "0.5px solid #e5e7eb" }}>
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-gray-900 break-words">{course.Title}</h2>
                    <p className="text-xs mt-0.5" style={{ color: "#6b7280" }}>Added {formatDay(course.DateCreated)} · {course.lessons.length} {course.lessons.length === 1 ? "lesson" : "lessons"}</p>
                  </div>
                  {isStaff && <AddLessonForm courseId={course.CourseID} />}
                </div>
                {isStaff && (
                  <div className="mb-4">
                    <ManageControls kind="course" id={course.CourseID} title={course.Title} impact={course.impact} />
                  </div>
                )}

                {/* Cards fill the width: one column on phones, two on tablets, three on large screens. */}
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                  {[...course.lessons]
                    .sort((a, b) => a.SequenceOrder - b.SequenceOrder)
                    .map((lesson) => (
                      <div key={lesson.LessonID} style={cardStyle} className="flex flex-col rounded-xl transition-shadow duration-200 hover:shadow-sm">
                        <Link href={`/lessons/${lesson.LessonID}/video`} className="flex flex-col gap-3 p-4 sm:p-5 flex-1 no-underline">
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-full text-sm font-bold"
                              style={{ background: "#f9fafb", border: "0.5px solid #e5e7eb", color: "#6b7280" }}
                            >
                              {lesson.SequenceOrder}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[15px] font-semibold text-gray-900 break-words leading-snug">{lesson.Title}</p>
                              <p className="text-xs mt-1" style={{ color: "#6b7280" }}>
                                {lesson.lecturerName ? `By ${lesson.lecturerName} · ` : ""}Added {formatDay(lesson.DateCreated)}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pl-12 mt-auto">
                            <ContentBadge active={lesson.hasVideo} icon={PlayCircle} label="Video" />
                            <ContentBadge active={lesson.hasAudio} icon={Headphones} label="Audio" />
                            <ContentBadge active={lesson.hasNotes} icon={FileText} label="Notes" />
                            <ContentBadge active={lesson.hasZoom} icon={VideoIcon} label="Zoom recording" />
                            {!lesson.hasVideo && !lesson.hasAudio && !lesson.hasNotes && !lesson.hasZoom && <span className="text-xs" style={{ color: "#9ca3af" }}>Nothing added yet</span>}
                          </div>
                        </Link>
                        {isStaff && (
                          <div className="px-4 sm:px-5 pb-3 pt-1" style={{ borderTop: "0.5px solid #f3f4f6" }}>
                            <ManageControls kind="lesson" id={lesson.LessonID} title={lesson.Title} impact={lesson.impact ? `This permanently removes: ${lesson.impact}.` : "This lesson has no content yet."} />
                          </div>
                        )}
                      </div>
                    ))}
                </div>
                {course.lessons.length === 0 && (
                  <p className="text-sm" style={{ color: "#6b7280" }}>{isStaff ? "No lessons yet. Use Add lesson to create the first one." : "No lessons in this course yet."}</p>
                )}
              </section>
            ))}
            {isStaff && selectedCohort.courses.length > 0 && (
              <div className="pt-2"><AddCourseForm cohortId={selectedCohort.CohortID} /></div>
            )}
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}
