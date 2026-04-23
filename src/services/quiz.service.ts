import { prisma } from "../prisma.js";
import type { CreateQuizInput, UpdateQuizInput, CreateQuestionInput } from "../validation/schemas.js";

// ─────────────────────────────────────────────
// Quiz CRUD
// ─────────────────────────────────────────────

export const createQuiz = async (tenantId: string, courseId: string, data: CreateQuizInput) => {
  // Verify course ownership
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");

  return prisma.quiz.create({
    data: {
      course_id: courseId,
      title: data.title,
      description: data.description || null,
      time_limit: data.time_limit || null,
      passing_percentage: data.passing_percentage,
      max_attempts: data.max_attempts || null,
    },
  });
};

export const updateQuiz = async (tenantId: string, quizId: string, data: UpdateQuizInput) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { course: { select: { tenant_id: true } } },
  });
  if (!quiz) throw new Error("Quiz not found");
  if (quiz.course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this quiz");

  return prisma.quiz.update({
    where: { id: quizId },
    data: {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.time_limit !== undefined && { time_limit: data.time_limit }),
      ...(data.passing_percentage !== undefined && { passing_percentage: data.passing_percentage }),
      ...(data.max_attempts !== undefined && { max_attempts: data.max_attempts }),
    },
  });
};

export const getQuizByCourseId = async (courseId: string) => {
  return prisma.quiz.findMany({
    where: { course_id: courseId, is_active: true },
    include: {
      _count: { select: { questions: { where: { is_active: true } } } },
    },
  });
};

// ─────────────────────────────────────────────
// Questions
// ─────────────────────────────────────────────

export const addQuestions = async (tenantId: string, quizId: string, questions: CreateQuestionInput[]) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { course: { select: { tenant_id: true } } },
  });
  if (!quiz) throw new Error("Quiz not found");
  if (quiz.course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this quiz");

  const results = [];

  for (const q of questions) {
    const question = await prisma.question.create({
      data: {
        quiz_id: quizId,
        question_text: q.question_text,
        image_url: q.image_url || null,
        order: q.order,
        options: {
          createMany: {
            data: q.options.map((opt) => ({
              option_text: opt.option_text,
              is_correct: opt.is_correct,
            })),
          },
        },
      },
      include: { options: true },
    });
    results.push(question);
  }

  return results;
};

export const updateQuestion = async (tenantId: string, questionId: string, data: any) => {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { quiz: { include: { course: { select: { tenant_id: true } } } } },
  });
  if (!question) throw new Error("Question not found");
  if (question.quiz.course.tenant_id !== tenantId) throw new Error("Access denied");

  // Update question text/image
  const updated = await prisma.question.update({
    where: { id: questionId },
    data: {
      ...(data.question_text !== undefined && { question_text: data.question_text }),
      ...(data.image_url !== undefined && { image_url: data.image_url }),
      ...(data.order !== undefined && { order: data.order }),
    },
  });

  // If options are provided, replace them
  if (data.options && Array.isArray(data.options)) {
    await prisma.questionOption.deleteMany({ where: { question_id: questionId } });
    await prisma.questionOption.createMany({
      data: data.options.map((opt: any) => ({
        question_id: questionId,
        option_text: opt.option_text,
        is_correct: opt.is_correct,
      })),
    });
  }

  return prisma.question.findUnique({
    where: { id: questionId },
    include: { options: true },
  });
};

export const deleteQuestion = async (tenantId: string, questionId: string) => {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { quiz: { include: { course: { select: { tenant_id: true } } } } },
  });
  if (!question) throw new Error("Question not found");
  if (question.quiz.course.tenant_id !== tenantId) throw new Error("Access denied");

  return prisma.question.update({
    where: { id: questionId },
    data: { is_active: false },
  });
};

// ─────────────────────────────────────────────
// Quiz Attempts & Scoring
// ─────────────────────────────────────────────

export const getQuizQuestions = async (quizId: string) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    select: { time_limit: true, title: true, passing_percentage: true },
  });

  if (!quiz) throw new Error("Quiz not found");

  const questions = await prisma.question.findMany({
    where: { quiz_id: quizId, is_active: true },
    orderBy: { order: "asc" },
    include: {
      options: {
        select: { id: true, option_text: true },
      },
    },
  });

  return { quiz, questions };
};

export const startAttempt = async (staffId: string, quizId: string) => {
  const quiz = await prisma.quiz.findUnique({ where: { id: quizId } });
  if (!quiz) throw new Error("Quiz not found");

  // Check max attempts if set
  if (quiz.max_attempts !== null) {
    const attemptCount = await prisma.quizAttempt.count({
      where: { staff_id: staffId, quiz_id: quizId },
    });

    if (attemptCount >= quiz.max_attempts) {
      throw new Error(`You have reached the maximum number of attempts (${quiz.max_attempts}) for this quiz.`);
    }
  }

  return prisma.quizAttempt.create({
    data: {
      quiz_id: quizId,
      staff_id: staffId,
    },
  });
};

export const submitAnswer = async (staffId: string, attemptId: string, questionId: string, optionId: string) => {
  // Verify the attempt belongs to this staff
  const attempt = await prisma.quizAttempt.findUnique({ where: { id: attemptId } });
  if (!attempt) throw new Error("Quiz attempt not found");
  if (attempt.staff_id !== staffId) throw new Error("Access denied: this is not your attempt");
  if (attempt.completed_at) throw new Error("This quiz attempt has already been completed");

  // Upsert answer (allow changing answers before finishing)
  return prisma.quizAnswer.upsert({
    where: { attempt_id_question_id: { attempt_id: attemptId, question_id: questionId } },
    create: {
      attempt_id: attemptId,
      question_id: questionId,
      option_id: optionId,
    },
    update: {
      option_id: optionId,
    },
  });
};

export const finishAttempt = async (staffId: string, attemptId: string) => {
  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: { quiz: true },
  });
  if (!attempt) throw new Error("Quiz attempt not found");
  if (attempt.staff_id !== staffId) throw new Error("Access denied: this is not your attempt");
  if (attempt.completed_at) throw new Error("This quiz attempt has already been completed");

  // Get all answers for this attempt
  const answers = await prisma.quizAnswer.findMany({
    where: { attempt_id: attemptId },
    include: { option: { select: { is_correct: true } } },
  });

  // Count total questions
  const totalQuestions = await prisma.question.count({
    where: { quiz_id: attempt.quiz_id, is_active: true },
  });

  if (totalQuestions === 0) throw new Error("This quiz has no questions");

  // Calculate score
  const correctCount = answers.filter((a) => a.option.is_correct).length;
  const score = Math.round((correctCount / totalQuestions) * 100);
  const isPassed = score >= attempt.quiz.passing_percentage;

  // Update attempt
  return prisma.quizAttempt.update({
    where: { id: attemptId },
    data: {
      score,
      is_passed: isPassed,
      completed_at: new Date(),
    },
  });
};

export const getAttemptResult = async (staffId: string, attemptId: string) => {
  const attempt = await prisma.quizAttempt.findUnique({
    where: { id: attemptId },
    include: {
      quiz: { select: { title: true, passing_percentage: true, course_id: true } },
      answers: {
        include: {
          question: { select: { question_text: true } },
          option: { select: { option_text: true, is_correct: true } },
        },
      },
    },
  });

  if (!attempt) throw new Error("Quiz attempt not found");
  if (attempt.staff_id !== staffId) throw new Error("Access denied: this is not your attempt");

  return attempt;
};
