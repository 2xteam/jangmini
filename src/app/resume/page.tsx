import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { DocShell, DocSection } from '@/components/doc-shell';
import {
  getProfile,
  getByKind,
  getProjectList,
  getSkillGroups,
  type ProjectSummary,
} from '@/lib/portfolio';

export const metadata: Metadata = {
  title: '이력서 — 장민',
  description: '장민의 경력·대표 프로젝트·기술 스택·학력을 한 장으로 정리한 문서입니다.',
};

/**
 * 문서형 이력서.
 *
 * **대표 프로젝트만 싣는다.** 45건을 한 스크롤에 넣으면 TracX AI Agent(2026)가
 * 게시판 플랫폼(2014) 옆에 묻힌다. 전체는 /projects 가 필터와 함께 담당한다.
 *
 * `revalidate` 를 두는 이유 — 내용이 하루에 몇 번 바뀌는 종류가 아니고,
 * 요청마다 Atlas 를 때릴 이유가 없다. 재수집 후 최대 1시간이면 반영된다.
 */
export const revalidate = 3600;

/** 소개 바로 아래 「대표 성과」. 사이트 주인이 확정한 글이라 그대로 싣는다 */
const KEY_RESULTS = [
  '하루 약 10만 건을 실행하는 스케줄 약 560개를 Windows 서버 2대에서 Node로 옮겼습니다',
  'AI 개발 도구 5종을 혼자 만들어 팀의 개발 방식을 바꿨고, 개발본부장을 포함한 개발자 23명이 모두 사용합니다',
  '5천만 행 테이블의 주소 조회를 102초에서 0.05초로 줄였습니다',
];

/** 항목이 이보다 많은 회사만 접는다. 한두 개를 숨기려고 접지는 않는다 */
const FOLD_OVER = 5;
/** 접을 때 먼저 보여 줄 항목 수. 첫 항목은 대개 회사 소개 문장이다 */
const FOLD_KEEP = 4;

type Highlight = { name: string | null; period: string | null; text: string };

/**
 * 「이름 (기간) — 설명」을 셋으로 나눈다. 글은 바꾸지 않고 자리만 나눈다.
 *
 * 이 꼴이 아닌 문장은 통째로 설명이 된다. 괄호 안에 연도가 없으면 기간이
 * 아니므로 이름에 그대로 둔다.
 */
function parseHighlight(raw: string): Highlight {
  const m = /^(.{1,60}?)\s+—\s+([\s\S]+)$/.exec(raw) ?? /^([^—]{1,120}\))\s+—\s+([\s\S]+)$/.exec(raw);
  if (!m) return { name: null, period: null, text: raw };
  const head = /^(.+?)\s*\(([^()]*\d{4}[^()]*)\)$/.exec(m[1]);
  return { name: head?.[1] ?? m[1], period: head?.[2] ?? null, text: m[2] };
}

/** 카드에는 요약의 첫 문장만 보인다. 나머지는 상세에 있다 */
const oneLine = (p: ProjectSummary) => p.summary?.split(/(?<=\.)\s+/)[0] ?? null;

/**
 * 접는 칸. **인쇄·PDF 에서는 접혀 있어도 모두 나온다.**
 *
 * `<details>` 를 쓴 이유 — 자바스크립트 없이 열리고, 브라우저의 페이지 내
 * 검색이 접힌 글까지 찾아 펼친다.
 */
function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group print:[&::details-content]:[content-visibility:visible] print:[&::details-content]:block">
      <summary className="text-muted-foreground hover:text-foreground flex max-w-[46rem] cursor-pointer list-none items-start gap-1.5 py-1 text-sm transition-colors print:hidden [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
        />
        <span>{label}</span>
      </summary>
      <div className="mt-3 print:mt-0">{children}</div>
    </details>
  );
}

function HighlightList({ items, bullets }: { items: Highlight[]; bullets: boolean }) {
  return (
    <ul
      className={`max-w-[46rem] text-sm leading-[1.8] ${
        bullets ? 'text-muted-foreground list-disc space-y-1 pl-4' : 'space-y-4'
      }`}
    >
      {items.map((h, i) => (
        <li key={i}>
          {h.name && (
            <p className="leading-[1.6]">
              <strong className="mr-2 font-semibold">{h.name}</strong>
              {h.period && (
                <span className="text-muted-foreground text-xs tabular-nums">{h.period}</span>
              )}
            </p>
          )}
          {bullets ? h.text : <p className="text-muted-foreground">{h.text}</p>}
        </li>
      ))}
    </ul>
  );
}

type Entry = { slug: string; title: string; summary?: string | null; company?: string | null };

function EntryGroup({ label, items }: { label: string; items: Entry[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 font-semibold">{label}</h3>
      <ul className="space-y-1">
        {items.map((e) => (
          <li key={e.slug}>
            {e.summary && (
              <span className="text-muted-foreground mr-2 inline-block min-w-[9.5rem] tabular-nums">
                {e.summary}
              </span>
            )}
            <span>{e.title}</span>
            {e.company && <span className="text-muted-foreground"> · {e.company}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 이력서용 카드. 기술 태그·회사는 상세에 있으므로 여기서는 뺀다 */
function ResumeProjectCard({ p }: { p: ProjectSummary }) {
  const summary = oneLine(p);
  return (
    <Link
      href={`/projects/${p.slug}`}
      className="hover:bg-accent/50 group border-foreground/20 flex flex-col rounded-2xl border p-4 transition-[background-color,opacity,border-color] print:break-inside-avoid"
    >
      <h3 className="font-semibold group-hover:underline">{p.title}</h3>
      <p className="text-muted-foreground mt-1 text-xs tabular-nums">
        {[p.roleLabel, p.period].filter(Boolean).join(' · ')}
      </p>
      {summary && <p className="mt-2 text-sm leading-[1.7]">{summary}</p>}
      <span className="text-muted-foreground group-hover:text-foreground mt-auto pt-3 text-sm transition-colors">
        상세 보기 →
      </span>
    </Link>
  );
}

export default async function ResumePage() {
  const [profile, experiences, featured, listed, skillGroups, education, certificates, activities] =
    await Promise.all([
      getProfile(),
      getByKind('experience'),
      getProjectList({ featuredOnly: true }),
      /** 목록에 실제로 보이는 건수. 합쳐진 원본은 빠진다 */
      getProjectList({ limit: 200 }),
      getSkillGroups(),
      getByKind('education'),
      getByKind('certificate'),
      getByKind('activity'),
    ]);

  /*
    소개는 **첫 소제목 앞까지**의 산문만 쓴다.

    예전에는 `about.slice(0, 4)` 로 앞 4문단을 잘랐다. 문단 수를 세는 규칙이라
    소개에 문단을 하나 더하면 뒤가 밀려 나가고, 반대로 문단이 적으면
    `### 기술` 블록이 딸려 들어왔다 — 실제로 둘 다 겪었다(2026-09-15).

    본문 뒤쪽의 기술·학력·자격은 04·05 절에 이미 있다. 여기 또 나오면
    같은 내용을 두 번 읽게 된다.
  */
  const about = (profile?.body ?? '')
    .split(/^#{2,}\s.*$/m)[0]
    .split(/\n{2,}/)
    .map((p) => p.replace(/\*\*/g, '').trim())
    .filter((p) => p && !p.startsWith('>') && !p.startsWith('!['));

  /**
   * 소개 본문에서 `### 이름` 절의 불릿만 꺼낸다.
   *
   * 병역처럼 **한 줄짜리 기본 사항**이 갈 곳이 마땅치 않아서다. 소개는
   * 첫 소제목 앞까지만 쓰므로 그냥 두면 화면에서 사라진다. 원본은 계속
   * Notion(소개 본문)에 두고 여기서 꺼내 쓴다 — 두 곳에 적지 않는다.
   */
  const sectionItems = (name: string) => {
    const body = profile?.body ?? '';
    const m = new RegExp(`^#{2,}\\s*${name}\\s*$`, 'm').exec(body);
    if (!m) return [] as string[];
    const after = body.slice(m.index + m[0].length);
    const out: string[] = [];
    for (const line of after.split('\n')) {
      if (/^#{2,}\s/.test(line)) break;
      const b = /^\s*[-*]\s+(.+)$/.exec(line);
      if (b) out.push(b[1].replace(/\*\*/g, '').trim());
    }
    return out;
  };

  /** 지원 판단에 덜 쓰이는 것은 접어서 맨 아래에 둔다. 병역은 소개 본문의 `### 병역` 이 원본이다 */
  const extras: { label: string; items: Entry[] }[] = [
    { label: '교육 및 대외활동', items: activities },
    {
      label: '병역',
      items: sectionItems('병역').map((title, n) => ({ slug: `military-${n}`, title })),
    },
  ].filter((g) => g.items.length > 0);

  return (
    <DocShell
      title="이력서"
      lead="14년차 풀스택 개발자. 경력과 대표 프로젝트를 한 장으로 정리했습니다."
      aside={
        <div className="text-muted-foreground space-y-1.5 text-sm">
          {(profile?.links ?? []).map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground block truncate transition-colors"
            >
              {l.label}
            </a>
          ))}
        </div>
      }
    >
      <DocSection no="01" title="소개">
        {/* 폭을 46rem 으로 묶는다 — 화면 폭을 다 쓰면 한 줄이 너무 길다 */}
        <div className="max-w-[46rem] space-y-4 text-[15px] leading-[1.85]">
          {about.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <h3 className="mt-8 font-semibold">대표 성과</h3>
        <ul className="mt-2 max-w-[46rem] list-disc space-y-2 pl-4 text-[15px] leading-[1.7] font-medium">
          {KEY_RESULTS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </DocSection>

      <DocSection no="02" title="경력">
        <ol className="space-y-8 border-l pl-5">
          {experiences.map((e) => {
            const items = (e.highlights ?? []).map(parseHighlight);
            /** 이름 붙은 항목이 하나도 없으면 문장 나열이다. 그때만 점을 찍는다 */
            const bullets = items.every((h) => !h.name);
            const fold = items.length > FOLD_OVER;
            const shown = fold ? items.slice(0, FOLD_KEEP) : items;
            const rest = fold ? items.slice(FOLD_KEEP) : [];
            const restNames = rest.flatMap((h) => (h.name ? [h.name] : []));
            return (
              <li key={e.slug} className="relative">
                <span className="bg-primary absolute top-2 -left-[1.4rem] h-2 w-2 rounded-full" />
                <div className="text-muted-foreground text-xs tabular-nums">{e.period?.label}</div>
                <h3 className="mt-0.5 text-lg font-semibold">{e.title}</h3>
                {items.length > 0 && (
                  <div className="mt-2 space-y-4">
                    <HighlightList items={shown} bullets={bullets} />
                    {rest.length > 0 && (
                      <Fold label={[`${rest.length}개 더 보기`, ...restNames].join(' · ')}>
                        <HighlightList items={rest} bullets={bullets} />
                      </Fold>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </DocSection>

      <DocSection
        no="03"
        title="대표 프로젝트"
        action={
          <Link href="/projects" className="text-muted-foreground text-sm hover:underline">
            전체 {listed.length}건 →
          </Link>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {featured.map((p) => (
            <ResumeProjectCard key={p.slug} p={p} />
          ))}
        </div>
      </DocSection>

      <DocSection no="04" title="기술 스택">
        <div className="space-y-3">
          {skillGroups.map((g) => (
            <div key={g.category} className="text-sm sm:flex">
              <span className="text-muted-foreground block sm:mr-2 sm:inline-block sm:min-w-[11rem]">
                {g.category}
              </span>
              <span>{g.items.map((i) => i.name).join(' · ')}</span>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection no="05" title="학력 · 자격 · 활동">
        <div className="space-y-5 text-sm">
          <EntryGroup label="학력" items={education} />
          <EntryGroup label="자격증" items={certificates} />
          {extras.length > 0 && (
            <Fold label={extras.map((g) => g.label).join(' · ')}>
              <div className="space-y-5">
                {extras.map((g) => (
                  <EntryGroup key={g.label} {...g} />
                ))}
              </div>
            </Fold>
          )}
        </div>
      </DocSection>
    </DocShell>
  );
}
