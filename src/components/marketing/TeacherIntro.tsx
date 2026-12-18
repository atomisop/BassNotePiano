import { ArrowUpRight } from "@/components/ui/appIcons";
import type { TeacherProfile } from "@/lib/teacherProfile";

export function TeacherIntro({ teacher }: { teacher: TeacherProfile }) {
  return (
    <section className="teacher-intro" aria-labelledby="teacher-name">
      <div>
        <p>Meet your teacher</p>
        <h2 id="teacher-name">{teacher.name}</h2>
      </div>
      <div>
        <p>{teacher.introduction}</p>
        {teacher.performance && (
          <a className="site-link" href={teacher.performance} target="_blank" rel="noopener noreferrer">
            Watch on YouTube <ArrowUpRight size={17} aria-hidden />
          </a>
        )}
      </div>
    </section>
  );
}
