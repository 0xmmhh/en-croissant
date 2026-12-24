import type { TFunction } from "i18next";
import { ANNOTATION_ICONS, ANNOTATION_INFO, type Annotation } from "./annotation";
import type { LiveMoveGrade } from "./liveMoveGrade";

export type MoveGrade = {
    label: string;
    symbol: string;
    icon?: string;
};

export function liveGradeLabel(grade: LiveMoveGrade, t: TFunction) {
    switch (grade) {
        case "best":
            return t("Board.Live.Best", "Best move");
        case "great":
            return t("Board.Live.Great", "Great move");
        case "good":
            return t("Board.Live.Good", "Good move");
        case "inaccuracy":
            return t("Board.Live.Inaccuracy", "Inaccuracy");
        case "mistake":
            return t("Board.Live.Mistake", "Mistake");
        case "blunder":
            return t("Board.Live.Blunder", "Blunder");
    }
}

export const liveGradeSymbols: Record<LiveMoveGrade, string> = {
    best: "✓",
    great: "!!",
    good: "!",
    inaccuracy: "?!",
    mistake: "?",
    blunder: "??",
};

export const liveGradeIcons: Record<LiveMoveGrade, string> = {
    best: "/annotations/best.svg",
    great: ANNOTATION_ICONS["!!"]!,
    good: ANNOTATION_ICONS["!"]!,
    inaccuracy: ANNOTATION_ICONS["?!"]!,
    mistake: ANNOTATION_ICONS["?"]!,
    blunder: ANNOTATION_ICONS["??"]!,
};

export function liveMoveGradeToInfo(grade: LiveMoveGrade, t: TFunction): MoveGrade {
    return {
        label: liveGradeLabel(grade, t),
        symbol: liveGradeSymbols[grade],
        icon: liveGradeIcons[grade],
    };
}

export function annotationToMoveGrade(annotation: Annotation, t: TFunction): MoveGrade | undefined {
    const icon = ANNOTATION_ICONS[annotation];
    if (!icon) return undefined;
    const info = ANNOTATION_INFO[annotation];
    const label = info.translationKey ? t(`Annotate.${info.translationKey}`) : info.name;
    return { label, symbol: annotation, icon };
}

export function firstAnnotationMoveGrade(
    annotations: Annotation[],
    t: TFunction,
): MoveGrade | undefined {
    for (const annotation of annotations) {
        const grade = annotationToMoveGrade(annotation, t);
        if (grade) return grade;
    }
    return undefined;
}
