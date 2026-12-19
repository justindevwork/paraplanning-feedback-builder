import type {
  CaseCardData,
  StudyScoreSummaryMetrics,
  StudyScoreTier,
  StudyScoreTrend,
  WeekSnapshot,
} from '../types';
import { formatAveragePercent } from './studyScores';

export const STUDY_SUMMARY_VARIATION_COUNT = 10;

interface StudySummaryContext {
  weekNumber: number;
  weeklyAvg: string;
  overallAvg: string;
}

type SummaryBuilder = (ctx: StudySummaryContext) => string;

/**
 * 10 distinct executive phrasing variations per (Weekly Score Tier × Overall Average Trend) bucket.
 * Thresholds:
 *   - Strong: >= 95%
 *   - On Track: 85% – 94.99%
 *   - Needs Focus: < 85%
 * Trends:
 *   - Improving: > +0.5% vs prior overall average
 *   - Steady: within ±0.5% of prior overall average
 *   - Dipping: < -0.5% vs prior overall average
 *   - Baseline: first scored week (no prior cumulative scores yet)
 */
const STUDY_SUMMARY_BANK: Record<StudyScoreTier, Record<StudyScoreTrend, SummaryBuilder[]>> = {
  Strong: {
    Improving: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] delivered an outstanding Week ${weekNumber} performance with a ${weeklyAvg} weekly average, lifting their overall average to ${overallAvg}. This upward trajectory reflects strong mastery of the foundational paraplanning concepts covered to date.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] excelled across Week ${weekNumber} assessments (${weeklyAvg} weekly average), further strengthening their cumulative average to ${overallAvg}. Continuing this momentum will build an excellent platform for upcoming advice-writing modules.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With an impressive ${weeklyAvg} average in Week ${weekNumber}, [Trainee] pushed their overall average upward to ${overallAvg}. Their grasp of the self-paced curriculum is clearly accelerating each week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] achieved standout assessment results in Week ${weekNumber} at ${weeklyAvg}, moving their overall average up to ${overallAvg}. This steady climb highlights consistent preparation and strong retention of technical compliance requirements.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `An exceptional Week ${weekNumber} average of ${weeklyAvg} has raised [Trainee]'s cumulative average to ${overallAvg}. Their disciplined study habits and growing accuracy position them very well for the transition to practical SoA cases.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] posted a strong ${weeklyAvg} average across Week ${weekNumber} quizzes and activities, edging their overall average higher to ${overallAvg}. They continue to demonstrate thorough comprehension across every completed module.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Strong execution throughout Week ${weekNumber} earned [Trainee] a ${weeklyAvg} weekly average and lifted their overall standing to ${overallAvg}. This positive trend underscores both technical confidence and strong attention to detail.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] turned in a high-calibre Week ${weekNumber} performance (${weeklyAvg}), nudging their cumulative score upward to ${overallAvg}. Maintaining this level of engagement will make the upcoming shift to full advice drafting seamless.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Week ${weekNumber} saw [Trainee] reach a ${weeklyAvg} assessment average, elevating their overall average to ${overallAvg}. Their consistent upward progression reflects genuine command of the core paraplanning syllabus.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] built further momentum in Week ${weekNumber} with a ${weeklyAvg} average, bringing their overall average up to ${overallAvg}. They are mastering the study materials at an impressive standard ahead of practical case work.`,
    ],
    Steady: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] continues to progress very well through the program, achieving a ${weeklyAvg} average in Week ${weekNumber} and maintaining a strong ${overallAvg} overall average. This level of consistency establishes a dependable foundation for upcoming SoA drafting.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] sustained high assessment standards throughout Week ${weekNumber} (${weeklyAvg} weekly average), keeping their overall average firmly anchored at ${overallAvg}. Their reliable accuracy across modules is a strong indicator of readiness for later stages.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Another strong showing in Week ${weekNumber} saw [Trainee] record a ${weeklyAvg} average, holding their cumulative score steady at ${overallAvg}. They consistently demonstrate thorough understanding of the core paraplanning material.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] maintained impressive precision in Week ${weekNumber} with a ${weeklyAvg} weekly average, keeping their overall average at ${overallAvg}. Sustaining this steady pace will support a smooth transition into practical advice writing.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With a Week ${weekNumber} average of ${weeklyAvg} and an overall average holding at ${overallAvg}, [Trainee] continues to perform at a consistently high level across self-paced study assessments.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] delivered another dependable set of results in Week ${weekNumber} (${weeklyAvg}), preserving an excellent ${overallAvg} overall average. Their disciplined approach to quizzes and activities keeps training progression firmly on track.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Consistently high accuracy remained a hallmark of [Trainee]'s Week ${weekNumber} work, with a ${weeklyAvg} average keeping their cumulative standing steady at ${overallAvg}.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] matched their strong prior standard in Week ${weekNumber} with a ${weeklyAvg} assessment average, maintaining a ${overallAvg} overall average. Their solid grasp of technical principles continues to stand out.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Recording ${weeklyAvg} in Week ${weekNumber} keeps [Trainee]'s overall average locked in at ${overallAvg}. This sustained level of performance puts them in an advantageous position as module complexity increases.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] kept up their excellent study rhythm in Week ${weekNumber}, posting ${weeklyAvg} for the week and sustaining a ${overallAvg} overall average across the program so far.`,
    ],
    Dipping: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] maintained a strong Week ${weekNumber} average of ${weeklyAvg}; while their overall average eased slightly to ${overallAvg}, their performance remains well above benchmark across more detailed curriculum topics.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Even with a minor adjustment in cumulative average to ${overallAvg}, [Trainee] delivered a strong ${weeklyAvg} average in Week ${weekNumber}. Their comprehension of the core syllabus remains highly dependable.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] achieved a high ${weeklyAvg} weekly average in Week ${weekNumber}, keeping their overall average at a very healthy ${overallAvg} despite slightly tougher assessment material this week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Although [Trainee]'s cumulative average edged down marginally to ${overallAvg}, their Week ${weekNumber} average of ${weeklyAvg} confirms continued mastery of the training modules.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] posted a strong ${weeklyAvg} average across Week ${weekNumber} assessments; the slight dip in overall average to ${overallAvg} is minor and reflects no concern regarding technical readiness.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `While the overall average moderated slightly to ${overallAvg}, [Trainee]'s ${weeklyAvg} performance in Week ${weekNumber} still comfortably exceeds the strong performance threshold.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] remained firmly in top-tier territory during Week ${weekNumber} at ${weeklyAvg}, with their overall average settling at an impressive ${overallAvg} as topics increased in complexity.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `A minor softening in overall average to ${overallAvg} does not detract from [Trainee]'s strong ${weeklyAvg} result in Week ${weekNumber}; their technical foundation remains very solid.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] continued to clear the 95% benchmark in Week ${weekNumber} with ${weeklyAvg}, leaving their overall average at a strong ${overallAvg} heading into next week's modules.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Despite a modest dip in the running average to ${overallAvg}, [Trainee]'s ${weeklyAvg} Week ${weekNumber} average demonstrates sustained command of the paraplanning study curriculum.`,
    ],
    Baseline: [
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] made an impressive start to the self-paced curriculum in Week ${weekNumber}, achieving a strong ${weeklyAvg} assessment average. This early precision sets an excellent foundation for the weeks ahead.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] opened their Week ${weekNumber} assessments at a high standard with a ${weeklyAvg} average, demonstrating clear comprehension of the foundational paraplanning topics.`,
      ({ weekNumber, weeklyAvg }) =>
        `An excellent Week ${weekNumber} baseline of ${weeklyAvg} highlights [Trainee]'s thorough engagement with the study modules and readiness to build on these core concepts.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] established strong early momentum in Week ${weekNumber} by posting a ${weeklyAvg} average across completed quizzes and activities.`,
      ({ weekNumber, weeklyAvg }) =>
        `Starting with a ${weeklyAvg} assessment average in Week ${weekNumber}, [Trainee] has shown strong attention to detail and disciplined study habits from the outset.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] delivered a standout initial benchmark in Week ${weekNumber} (${weeklyAvg}), reflecting confident understanding of the introductory compliance and advice topics.`,
      ({ weekNumber, weeklyAvg }) =>
        `Week ${weekNumber} results were very encouraging, with [Trainee] recording a ${weeklyAvg} average that places them well ahead of training expectations early in the program.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] set a high bar in Week ${weekNumber} with a ${weeklyAvg} weekly average, showing strong grasp of the foundational principles needed for later SoA work.`,
      ({ weekNumber, weeklyAvg }) =>
        `A strong opening average of ${weeklyAvg} in Week ${weekNumber} reflects [Trainee]'s diligent preparation and accurate application of the study materials.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] kicked off Week ${weekNumber} assessments smoothly with a ${weeklyAvg} average, establishing a very solid technical baseline for the remainder of the study phase.`,
    ],
  },

  'On Track': {
    Improving: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] showed welcome upward momentum in Week ${weekNumber} with a ${weeklyAvg} average, lifting their overall average to ${overallAvg}. Continuing to sharpen attention on finer assessment details will push scores even higher.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `A solid ${weeklyAvg} result in Week ${weekNumber} moved [Trainee]'s cumulative average up to ${overallAvg}. This improving trend reflects growing confidence and stronger alignment with the curriculum.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] made encouraging progress in Week ${weekNumber}, achieving ${weeklyAvg} and raising their overall average to ${overallAvg}. Keeping up this steady study cadence will further strengthen technical consistency.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Week ${weekNumber} brought positive improvement for [Trainee], with a ${weeklyAvg} weekly average nudging their overall score upward to ${overallAvg}. Targeted review of minor missed points will help sustain this climb.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] is trending in the right direction after posting ${weeklyAvg} in Week ${weekNumber}, lifting their overall average to ${overallAvg}. Their comprehension of core paraplanning concepts continues to mature steadily.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With ${weeklyAvg} across Week ${weekNumber} assessments, [Trainee] improved their overall average to ${overallAvg}. Building on this positive trajectory will prepare them well for upcoming case applications.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] delivered a constructive Week ${weekNumber} uplift at ${weeklyAvg}, pushing their cumulative standing to ${overallAvg}. Regular debrief participation and careful quiz review are clearly paying off.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Steady improvement continued in Week ${weekNumber}, as [Trainee] achieved ${weeklyAvg} and raised their overall average to ${overallAvg}. They remain well on track against program benchmarks.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] strengthened their overall average to ${overallAvg} following a dependable ${weeklyAvg} showing in Week ${weekNumber}. Continuing to reinforce finer compliance nuances will support further gains.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `An improved Week ${weekNumber} average of ${weeklyAvg} has carried [Trainee]'s cumulative average up to ${overallAvg}, demonstrating solid progression through the self-paced study phase.`,
    ],
    Steady: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] remained reliably on track in Week ${weekNumber} with a ${weeklyAvg} weekly average, keeping their overall average steady at ${overallAvg}. Reviewing minor assessment gaps will help lift scores toward the top tier.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] delivered a dependable Week ${weekNumber} performance (${weeklyAvg}), maintaining an overall average of ${overallAvg}. Their consistent progress across modules keeps them well aligned with training milestones.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With a ${weeklyAvg} average in Week ${weekNumber} and an overall average holding at ${overallAvg}, [Trainee] is progressing steadily through the self-paced curriculum.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] maintained solid, on-track results throughout Week ${weekNumber} at ${weeklyAvg}, leaving their cumulative average steady at ${overallAvg}. Continued focus on technical detail will support further polish.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Week ${weekNumber} assessment performance tracked neatly against expectations (${weeklyAvg}), holding [Trainee]'s overall average at ${overallAvg}. They are building a sound working understanding of the syllabus.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] posted a consistent ${weeklyAvg} average in Week ${weekNumber}, keeping their overall standing right at ${overallAvg}. Staying structured with revision notes will help push accuracy even higher next week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Steady execution across Week ${weekNumber} quizzes and activities earned [Trainee] a ${weeklyAvg} average, sustaining a healthy ${overallAvg} overall average.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] stayed firmly on schedule in Week ${weekNumber} with a ${weeklyAvg} average and a consistent ${overallAvg} overall score. Targeted review of trickier quiz questions will help build added precision.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Maintaining ${weeklyAvg} in Week ${weekNumber} keeps [Trainee]'s cumulative average steady at ${overallAvg}, reflecting reliable engagement with the training materials.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] continued to progress at a dependable pace in Week ${weekNumber} (${weeklyAvg} weekly, ${overallAvg} overall), meeting program expectations cleanly.`,
    ],
    Dipping: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] remained on track in Week ${weekNumber} with a ${weeklyAvg} average, though their overall average eased slightly to ${overallAvg}. Revisiting the more complex sections covered this week will help restore earlier momentum.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `While [Trainee]'s cumulative average dipped modestly to ${overallAvg}, their Week ${weekNumber} average of ${weeklyAvg} remains comfortably within the on-track range. A brief review of missed quiz concepts will quickly tighten accuracy.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] delivered a solid ${weeklyAvg} average in Week ${weekNumber}, with the overall average softening slightly to ${overallAvg} as module detail increased. Slowing down on multi-part questions should lift scores right back up.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Although the running average edged down to ${overallAvg}, [Trainee] still cleared the on-track benchmark in Week ${weekNumber} at ${weeklyAvg}. Targeted clarification during debriefs will reinforce these newer topics.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] stayed within expected benchmarks in Week ${weekNumber} (${weeklyAvg}), with a slight pullback in overall average to ${overallAvg}. Reviewing feedback on this week's trickier activities will help rebuild upward momentum.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Week ${weekNumber} produced a respectable ${weeklyAvg} average for [Trainee], though their overall average nudged down to ${overallAvg}. Giving extra review time to denser compliance topics will pay dividends next week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] tracked solidly at ${weeklyAvg} in Week ${weekNumber}, even as their cumulative average eased slightly to ${overallAvg}. Double-checking assessment prompts before submitting will help regain higher marks.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Despite a modest dip in overall average to ${overallAvg}, [Trainee]'s Week ${weekNumber} score of ${weeklyAvg} reflects steady capability. We will reinforce the specific concepts that proved slightly trickier this week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] remained on track through Week ${weekNumber} at ${weeklyAvg}, while the overall average moderated to ${overallAvg}. Consolidating notes on this week's modules will help push upcoming averages higher.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With ${weeklyAvg} in Week ${weekNumber} and an overall average now at ${overallAvg}, [Trainee] is still progressing reliably; a quick recap of missed questions will help bring their trend back upward.`,
    ],
    Baseline: [
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] made a solid, on-track start in Week ${weekNumber} with a ${weeklyAvg} assessment average. Continuing to review minor missed points during debriefs will help build even stronger precision.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] established a dependable Week ${weekNumber} baseline at ${weeklyAvg}, demonstrating sound initial comprehension of the self-paced paraplanning syllabus.`,
      ({ weekNumber, weeklyAvg }) =>
        `An encouraging ${weeklyAvg} average in Week ${weekNumber} puts [Trainee] neatly on track early in the program, with clear potential to climb even higher as familiarity grows.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] began Week ${weekNumber} assessments reliably with a ${weeklyAvg} average, showing good engagement across the introductory modules.`,
      ({ weekNumber, weeklyAvg }) =>
        `Posting ${weeklyAvg} in Week ${weekNumber} provides a healthy starting benchmark for [Trainee], aligned well with training expectations for this stage.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] navigated the initial Week ${weekNumber} quizzes and activities smoothly at ${weeklyAvg}, laying a constructive foundation for upcoming technical modules.`,
      ({ weekNumber, weeklyAvg }) =>
        `Week ${weekNumber} results were solidly on track at ${weeklyAvg}, showing that [Trainee] is absorbing core concepts well while refining finer details.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] opened their assessment record with a dependable ${weeklyAvg} average in Week ${weekNumber}; regular revision habits will help lift scores toward 95%+ in coming weeks.`,
      ({ weekNumber, weeklyAvg }) =>
        `A solid opening score of ${weeklyAvg} in Week ${weekNumber} confirms [Trainee] is settling well into the self-paced study cadence.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] got underway cleanly in Week ${weekNumber} with a ${weeklyAvg} average, meeting expected benchmarks across the early curriculum topics.`,
    ],
  },

  'Needs Focus': {
    Improving: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] recorded a ${weeklyAvg} average in Week ${weekNumber}; while scores remain below our 85% target, it is encouraging to see their overall average trending upward to ${overallAvg}. Targeted revision and structured check-ins will help sustain this progress.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Although Week ${weekNumber}'s average of ${weeklyAvg} indicates areas still needing reinforcement, [Trainee] lifted their cumulative average to ${overallAvg}. Continued coaching on core concepts will help close the remaining gap.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] showed positive movement this week by raising their overall average to ${overallAvg}, with a Week ${weekNumber} average of ${weeklyAvg}. Building stronger pre-quiz review habits will be our priority to push scores above 85%.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `While ${weeklyAvg} in Week ${weekNumber} sits below target, the upward shift in [Trainee]'s overall average to ${overallAvg} is a constructive sign. Focused walkthroughs of key topics next week will help accelerate improvement.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] nudged their cumulative average up to ${overallAvg} following a ${weeklyAvg} Week ${weekNumber} average. We will build on this upward trend with closer revision support to reach the on-track benchmark.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Week ${weekNumber} (${weeklyAvg}) still requires focused technical reinforcement, yet [Trainee]'s improving overall average (${overallAvg}) shows their study adjustments are starting to take hold.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] is making gradual headway—lifting their overall average to ${overallAvg} alongside a ${weeklyAvg} Week ${weekNumber} score. Additional guided debrief time will help solidify understanding above 85%.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Despite Week ${weekNumber}'s ${weeklyAvg} average sitting under benchmark, [Trainee]'s overall trajectory moved positively to ${overallAvg}. Keeping revision structured and checking in earlier on tricky topics will build further confidence.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] demonstrated encouraging effort in Week ${weekNumber}, moving their overall average upward to ${overallAvg} with a ${weeklyAvg} weekly mark. Continued targeted practice will help lift weekly results onto target.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `An uptick in cumulative average to ${overallAvg} paired with a ${weeklyAvg} Week ${weekNumber} score shows [Trainee] is moving in the right direction, with focused technical review planned next week to push past 85%.`,
    ],
    Steady: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] posted a ${weeklyAvg} average in Week ${weekNumber}, keeping their overall average at ${overallAvg}, which remains below our 85% target. Next week we will prioritise focused concept review and closer check-ins to lift comprehension.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Assessment scores in Week ${weekNumber} (${weeklyAvg}) and overall (${overallAvg}) indicate that closer technical reinforcement is needed. We have mapped out structured revision steps to help build accuracy steadily.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee]'s Week ${weekNumber} average of ${weeklyAvg} held their overall standing at ${overallAvg}. Dedicating extra time to reviewing module notes before attempting quizzes will be a key coaching focus next week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With Week ${weekNumber} at ${weeklyAvg} and the overall average remaining at ${overallAvg}, [Trainee] needs additional support across core curriculum concepts to move comfortably into the on-track band.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] remained below target this week (${weeklyAvg} weekly, ${overallAvg} overall), highlighting technical comprehension as our primary coaching priority. Targeted debrief walkthroughs will help close these gaps.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Results stayed flat below benchmark in Week ${weekNumber} (${weeklyAvg}, overall ${overallAvg}). Encouraging earlier questions when topics feel unclear will help [Trainee] turn understanding into stronger scores.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] recorded ${weeklyAvg} across Week ${weekNumber} assessments, leaving their overall average steady at ${overallAvg}. We will focus closely on structured study habits and revisiting foundational rules next week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Both the Week ${weekNumber} mark (${weeklyAvg}) and cumulative average (${overallAvg}) point to a need for tighter conceptual grounding. Scheduled trainer check-ins will support stronger quiz readiness going forward.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee]'s scores held at ${weeklyAvg} for Week ${weekNumber} (${overallAvg} overall), showing that extra reinforcement on key compliance details is required before progressing to heavier case work.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `To lift [Trainee]'s results from ${weeklyAvg} this week (${overallAvg} overall) into the 85%+ range, we will focus next week on methodical note review and walking through missed assessment questions together.`,
    ],
    Dipping: [
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] experienced a more challenging Week ${weekNumber} with a ${weeklyAvg} average, bringing their overall average down to ${overallAvg}. We will schedule focused revision and closer trainer support next week to rebuild confidence and accuracy.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Week ${weekNumber}'s results (${weeklyAvg}) pulled [Trainee]'s cumulative average down to ${overallAvg}, signalling that this week's topics require immediate reinforcement before moving ahead.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee]'s assessment average dipped to ${weeklyAvg} in Week ${weekNumber} (overall ${overallAvg}). Prioritising a structured walkthrough of missed concepts and unhurried quiz preparation will be our immediate focus.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `A softer Week ${weekNumber} outcome of ${weeklyAvg} lowered [Trainee]'s overall average to ${overallAvg}. We will slow down to review foundational gaps together and restore stronger assessment consistency next week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] found this week's material tougher, averaging ${weeklyAvg} in Week ${weekNumber} and shifting their overall average to ${overallAvg}. Proactive mid-week check-ins and targeted revision will help reverse this dip promptly.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `With Week ${weekNumber} coming in at ${weeklyAvg} and the overall average easing to ${overallAvg}, closing technical gaps on the current module is our top coaching priority heading into next week.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee]'s scores softened in Week ${weekNumber} (${weeklyAvg} weekly, ${overallAvg} overall), highlighting a need for deeper pre-assessment review and guided clarification during debrief sessions.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `Following a dip to ${weeklyAvg} in Week ${weekNumber} (overall ${overallAvg}), we will partner closely with [Trainee] to unpack the areas that caused difficulty and rebuild momentum above the 85% benchmark.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `This week's ${weeklyAvg} average brought [Trainee]'s running score to ${overallAvg}. Reinforcing core compliance concepts through practical examples next week will help get results back on track.`,
      ({ weekNumber, weeklyAvg, overallAvg }) =>
        `[Trainee] faced headwinds in Week ${weekNumber} (${weeklyAvg}), nudging the cumulative average to ${overallAvg}; targeted one-on-one review of missed items will help stabilise performance quickly.`,
    ],
    Baseline: [
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] recorded a ${weeklyAvg} average in Week ${weekNumber}, which sits below our 85% benchmark and highlights early concepts to reinforce. Focusing on thorough module review before quiz attempts will help lift scores quickly next week.`,
      ({ weekNumber, weeklyAvg }) =>
        `Week ${weekNumber} opened with a ${weeklyAvg} assessment average for [Trainee], showing that additional grounding in the foundational syllabus will be beneficial. Structured trainer check-ins will help build momentum early.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee]'s initial Week ${weekNumber} average of ${weeklyAvg} indicates a few early knowledge gaps to address promptly. Reviewing missed questions together during debriefs will help establish stronger consistency.`,
      ({ weekNumber, weeklyAvg }) =>
        `Starting at ${weeklyAvg} in Week ${weekNumber}, [Trainee] will benefit from closer revision support and deliberate pacing through the self-paced materials to reach the 85%+ target band.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] found some of the introductory Week ${weekNumber} assessments challenging (${weeklyAvg}). Putting clear note-taking and pre-quiz check-ins in place next week will support a quick uplift.`,
      ({ weekNumber, weeklyAvg }) =>
        `An opening Week ${weekNumber} average of ${weeklyAvg} flags technical comprehension as an immediate coaching focus for [Trainee]; early guidance now will ensure solid footing for upcoming modules.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] posted ${weeklyAvg} across Week ${weekNumber} assessments, signalling that extra time consolidating core definitions and compliance rules is needed before tackling harder topics.`,
      ({ weekNumber, weeklyAvg }) =>
        `Week ${weekNumber}'s baseline of ${weeklyAvg} shows [Trainee] is still settling into the assessment standard; targeted revision and asking questions early will help lift upcoming results onto track.`,
      ({ weekNumber, weeklyAvg }) =>
        `[Trainee] averaged ${weeklyAvg} in their initial Week ${weekNumber} quizzes and activities. Walking through the key concepts behind missed items will help sharpen accuracy right away.`,
      ({ weekNumber, weeklyAvg }) =>
        `With an initial score of ${weeklyAvg} in Week ${weekNumber}, our focus next week will be helping [Trainee] strengthen study review routines so assessment results move steadily above 85%.`,
    ],
  },
};

const UNSCORED_STUDY_FALLBACKS: SummaryBuilder[] = [
  ({ weekNumber }) =>
    `[Trainee] progressed through the Week ${weekNumber} self-paced curriculum modules, with assessment scores still pending completion. Finishing the remaining quizzes and activities will give us a clear benchmark heading into next week.`,
  ({ weekNumber }) =>
    `[Trainee] engaged steadily with the Week ${weekNumber} study topics while preparing to complete the associated quizzes and activities. We look forward to reviewing assessment results once submitted.`,
  ({ weekNumber }) =>
    `Curriculum coverage advanced as planned during Week ${weekNumber}, with [Trainee] working through module content ahead of finalising upcoming assessment items.`,
  ({ weekNumber }) =>
    `[Trainee] made constructive headway across Week ${weekNumber} learning modules, and completing the pending quiz and activity checks next week will round out this milestone cleanly.`,
  ({ weekNumber }) =>
    `Week ${weekNumber} focused on building core understanding across assigned study topics, with [Trainee] positioned to record formal quiz and activity scores as modules wrap up.`,
  ({ weekNumber }) =>
    `[Trainee] stayed active across Week ${weekNumber} curriculum sessions; once pending assessments are finalised, we will review score benchmarks together.`,
  ({ weekNumber }) =>
    `Good engagement across the Week ${weekNumber} study syllabus sets [Trainee] up to complete the remaining assessment components smoothly next week.`,
  ({ weekNumber }) =>
    `[Trainee] worked methodically through Week ${weekNumber} module content, with pending quizzes and activities scheduled to be completed shortly.`,
  ({ weekNumber }) =>
    `Steady study participation was evident throughout Week ${weekNumber}, and closing out the pending assessment items will confirm [Trainee]'s progress across these topics.`,
  ({ weekNumber }) =>
    `[Trainee] continued advancing through the Week ${weekNumber} training syllabus, with formal assessment scores to be reflected once pending items are submitted.`,
];

export function getStudySummaryBucketKey(metrics: StudyScoreSummaryMetrics): string {
  if (!metrics.tier) return 'Unscored::Baseline';
  return `${metrics.tier}::${metrics.trend}`;
}

export function getRecentStudySummaryUsage(
  rollingHistory: WeekSnapshot[],
  currentWeek: number
): Map<string, number> {
  const usage = new Map<string, number>();
  const prior = [...rollingHistory]
    .filter((snap) => snap.weekNumber !== currentWeek)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  for (const snap of prior) {
    if (
      snap.studySummaryBucketKey &&
      typeof snap.studySummaryVariationIndex === 'number' &&
      Number.isFinite(snap.studySummaryVariationIndex)
    ) {
      const idx =
        ((snap.studySummaryVariationIndex % STUDY_SUMMARY_VARIATION_COUNT) +
          STUDY_SUMMARY_VARIATION_COUNT) %
        STUDY_SUMMARY_VARIATION_COUNT;
      usage.set(`${snap.studySummaryBucketKey}::${idx}`, snap.weekNumber);
    }
  }
  return usage;
}

export function pickFreshStudySummaryIndex(
  currentWeek: number,
  bucketKey: string,
  rollingHistory: WeekSnapshot[]
): number {
  const recent = getRecentStudySummaryUsage(rollingHistory, currentWeek);
  const start =
    (((currentWeek - 1) % STUDY_SUMMARY_VARIATION_COUNT) + STUDY_SUMMARY_VARIATION_COUNT) %
    STUDY_SUMMARY_VARIATION_COUNT;

  for (let step = 0; step < STUDY_SUMMARY_VARIATION_COUNT; step++) {
    const candidate = (start + step) % STUDY_SUMMARY_VARIATION_COUNT;
    if (!recent.has(`${bucketKey}::${candidate}`)) {
      return candidate;
    }
  }
  return start;
}

function buildMixedModeSoaClause(cases: CaseCardData[]): string {
  const meaningful = cases.filter(
    (c) => c.title.trim().length > 0 || c.comments.some((cm) => cm.text.trim().length > 0)
  );
  if (meaningful.length === 0) return '';

  const rubricCases = meaningful.filter((c) => c.includeRubrics);
  const hasStrong = rubricCases.some(
    (c) => c.technicalAccuracy === 'Strong' || c.formatting === 'Strong'
  );
  const hasFocus = rubricCases.some(
    (c) => c.technicalAccuracy === 'Needs Focus' || c.formatting === 'Needs Focus'
  );
  const allCompleted = meaningful.every((c) => c.revisedDraft === 'Completed');

  if (hasFocus) {
    return ' Alongside study modules, continued coaching on assigned SoA drafting accuracy and template presentation will further strengthen practical case readiness.';
  }
  if (hasStrong && allCompleted) {
    return ' In parallel, [Trainee] also demonstrated strong execution across assigned SoA writing work, completing all draft stages cleanly.';
  }
  if (allCompleted) {
    return ' Alongside these study results, [Trainee] also completed all assigned SoA drafting milestones on schedule.';
  }
  return ' Alongside self-paced study, [Trainee] continues to make steady progress across assigned SoA drafting work.';
}

export interface RenderedStudySummary {
  text: string;
  bucketKey: string;
  tier: StudyScoreTier | null;
  trend: StudyScoreTrend;
  index: number;
  count: number;
  usedInWeek: number | null;
}

export function generateStudyOverallSummary(
  currentWeek: number,
  metrics: StudyScoreSummaryMetrics,
  variationIndex: number,
  rollingHistory: WeekSnapshot[],
  mixedSoaCases: CaseCardData[] = []
): RenderedStudySummary {
  const bucketKey = getStudySummaryBucketKey(metrics);
  const list = metrics.tier
    ? STUDY_SUMMARY_BANK[metrics.tier][metrics.trend]
    : UNSCORED_STUDY_FALLBACKS;

  const safeIndex = ((variationIndex % list.length) + list.length) % list.length;
  const recentUsage = getRecentStudySummaryUsage(rollingHistory, currentWeek);
  const usedInWeek = recentUsage.get(`${bucketKey}::${safeIndex}`) ?? null;

  const weeklyAvgStr =
    metrics.reportWeeklyAverage !== null ? formatAveragePercent(metrics.reportWeeklyAverage) : '—';
  const overallAvgStr =
    metrics.overallAverage !== null ? formatAveragePercent(metrics.overallAverage) : weeklyAvgStr;

  const baseSentence = list[safeIndex]({
    weekNumber: currentWeek,
    weeklyAvg: weeklyAvgStr,
    overallAvg: overallAvgStr,
  });

  const mixedClause = mixedSoaCases.length > 0 ? buildMixedModeSoaClause(mixedSoaCases) : '';

  return {
    text: `${baseSentence}${mixedClause}`,
    bucketKey,
    tier: metrics.tier,
    trend: metrics.trend,
    index: safeIndex,
    count: list.length,
    usedInWeek,
  };
}
