import { TestBed } from '@angular/core/testing';

import {
  Meal,
  MealFormState,
  MealPlannerService,
} from './meal-planner.service';

describe('MealPlannerService randomizePlan', () => {
  let service: MealPlannerService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MealPlannerService] });
    service = TestBed.inject(MealPlannerService);
    service.meals = [
      createMeal('vegetarian-1', true),
      createMeal('vegetarian-2', true),
      createMeal('other-1', false),
      createMeal('other-2', false),
    ];
    service.maxVegetarianMeals = 3;
    service.clearDraftPlan();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('reuses meals for a small library without changing chosen days', () => {
    const chosenMealId = service.meals[0].id;
    service.setDraftPlanMeal(0, chosenMealId);

    service.randomizePlan();

    const plannedMealIds = service.draftPlanMealIds.filter(
      (mealId): mealId is string => Boolean(mealId),
    );
    expect(service.draftPlanMealIds[0]).toBe(chosenMealId);
    expect(plannedMealIds.length).toBe(7);
    expect(service.getDraftVegetarianCount()).toBeLessThanOrEqual(3);
    expect(new Set(plannedMealIds).size).toBeLessThan(7);
  });

  it('keeps all meals unique when the library has at least seven meals', () => {
    service.meals = [
      ...service.meals,
      createMeal('other-3', false),
      createMeal('other-4', false),
      createMeal('other-5', false),
    ];

    service.randomizePlan();

    const plannedMealIds = service.draftPlanMealIds.filter(
      (mealId): mealId is string => Boolean(mealId),
    );
    expect(plannedMealIds.length).toBe(7);
    expect(new Set(plannedMealIds).size).toBe(7);
  });

  it('does not add leftovers when randomizing the plan', () => {
    service.meals.push({
      ...createMeal('leftovers-meal', false),
      mealType: 'leftovers',
    });

    service.randomizePlan();

    const plannedMeals = service.draftPlanMealIds
      .filter((mealId): mealId is string => Boolean(mealId))
      .map((mealId) => service.meals.find((meal) => meal.id === mealId));
    expect(plannedMeals.every((meal) => meal?.mealType !== 'leftovers')).toBeTrue();
  });

  it('shuffles draft meals across the seven days and persists the new order', () => {
    service.meals.forEach((meal, index) => {
      service.setDraftPlanMeal(index, meal.id);
    });
    const originalMealIds = [...service.draftPlanMealIds];
    spyOn(Math, 'random').and.returnValues(0, 0, 0, 0, 0, 0);

    service.shuffleDraftPlan();

    expect(service.draftPlanMealIds).not.toEqual(originalMealIds);
    expect([...service.draftPlanMealIds].sort()).toEqual(
      [...originalMealIds].sort(),
    );
    expect(
      JSON.parse(localStorage.getItem('meal-planner-draft-plan') ?? '{}')
        .mealIds,
    ).toEqual(service.draftPlanMealIds);
  });

  it('reorders meals into the dropped day and persists the shifted plan', () => {
    service.meals.forEach((meal, index) => {
      service.setDraftPlanMeal(index, meal.id);
    });

    service.reorderDraftPlan(0, 3);

    expect(service.draftPlanMealIds).toEqual([
      service.meals[1].id,
      service.meals[2].id,
      service.meals[3].id,
      service.meals[0].id,
      null,
      null,
      null,
    ]);
    expect(
      JSON.parse(localStorage.getItem('meal-planner-draft-plan') ?? '{}')
        .mealIds,
    ).toEqual(service.draftPlanMealIds);
  });

  it('reorders This Week meals and persists the shifted plan', () => {
    const mealIds = [
      service.meals[0].id,
      service.meals[1].id,
      service.meals[2].id,
      service.meals[3].id,
      null,
      null,
      null,
    ];
    service.plans = [
      {
        id: 'current-plan',
        weekStart: service.currentWeekStart(),
        mealIds,
        generatedAt: '2026-10-01T12:00:00.000Z',
      },
    ];

    service.reorderThisWeekPlan(0, 3);

    const expectedMealIds = [
      service.meals[1].id,
      service.meals[2].id,
      service.meals[3].id,
      service.meals[0].id,
      null,
      null,
      null,
    ];
    expect(service.thisWeekPlan?.mealIds).toEqual(expectedMealIds);
    expect(
      JSON.parse(localStorage.getItem('meal-planner-plans') ?? '[]')[0]
        .mealIds,
    ).toEqual(expectedMealIds);
  });

  it('changes one This Week meal and updates both usage counts', () => {
    const originalMeal = service.meals[0];
    const replacementMeal = service.meals[1];
    originalMeal.timesUsed = 4;
    replacementMeal.timesUsed = 2;
    const mealIds = [
      originalMeal.id,
      service.meals[2].id,
      service.meals[3].id,
      null,
      null,
      null,
      null,
    ];
    service.plans = [
      {
        id: 'current-plan',
        weekStart: service.currentWeekStart(),
        mealIds,
        generatedAt: '2026-10-01T12:00:00.000Z',
      },
    ];

    service.setThisWeekPlanMeal(0, replacementMeal.id);

    expect(service.thisWeekPlan?.mealIds).toEqual([
      replacementMeal.id,
      ...mealIds.slice(1),
    ]);
    expect(originalMeal.timesUsed).toBe(3);
    expect(replacementMeal.timesUsed).toBe(3);
    expect(
      JSON.parse(localStorage.getItem('meal-planner-plans') ?? '[]')[0]
        .mealIds,
    ).toEqual(service.thisWeekPlan?.mealIds);
    expect(
      JSON.parse(localStorage.getItem('meal-planner-meals') ?? '[]').map(
        (meal: Meal) => meal.timesUsed,
      ),
    ).toEqual(service.meals.map((meal) => meal.timesUsed));
  });

  it('removes one This Week meal and decrements its usage count', () => {
    const removedMeal = service.meals[0];
    removedMeal.timesUsed = 1;
    service.plans = [
      {
        id: 'current-plan',
        weekStart: service.currentWeekStart(),
        mealIds: [
          removedMeal.id,
          service.meals[1].id,
          null,
          null,
          null,
          null,
          null,
        ],
        generatedAt: '2026-10-01T12:00:00.000Z',
      },
    ];

    service.setThisWeekPlanMeal(0, null);

    expect(service.thisWeekPlan?.mealIds[0]).toBeNull();
    expect(service.thisWeekPlan?.mealIds[1]).toBe(service.meals[1].id);
    expect(removedMeal.timesUsed).toBe(0);
  });

  it('creates a This Week plan when choosing a meal before a plan exists', () => {
    const chosenMeal = service.meals[0];

    service.setThisWeekPlanMeal(2, chosenMeal.id);

    expect(service.thisWeekPlan?.mealIds).toEqual([
      null,
      null,
      chosenMeal.id,
      null,
      null,
      null,
      null,
    ]);
    expect(chosenMeal.timesUsed).toBe(1);
  });

  it('keeps usage counts when a meal remains elsewhere in This Week', () => {
    const repeatedMeal = service.meals[0];
    const replacementMeal = service.meals[1];
    repeatedMeal.timesUsed = 1;
    service.plans = [
      {
        id: 'current-plan',
        weekStart: service.currentWeekStart(),
        mealIds: [
          repeatedMeal.id,
          repeatedMeal.id,
          null,
          null,
          null,
          null,
          null,
        ],
        generatedAt: '2026-10-01T12:00:00.000Z',
      },
    ];

    service.setThisWeekPlanMeal(0, replacementMeal.id);

    expect(repeatedMeal.timesUsed).toBe(1);
    expect(replacementMeal.timesUsed).toBe(1);
  });

  it('restores meals, plans, settings, and the draft after a reload', () => {
    const mealId = service.meals[0].id;
    service.setDraftPlanMeal(2, mealId);
    service.setWeekStartDay(1);
    service.plans = [
      {
        id: 'saved-plan',
        weekStart: '2026-10-05',
        mealIds: [mealId, null, null, null, null, null, null],
        generatedAt: '2026-10-01T12:00:00.000Z',
      },
    ];
    service.setMaxVegetarianMeals(5);
    const expectedDraft = [...service.draftPlanMealIds];

    expect(
      JSON.parse(localStorage.getItem('meal-planner-meals') ?? '[]').map(
        (meal: Meal) => meal.id,
      ),
    ).toContain(mealId);
    expect(
      JSON.parse(localStorage.getItem('meal-planner-plans') ?? '[]'),
    ).toEqual(service.plans);
    expect(
      JSON.parse(localStorage.getItem('meal-planner-settings') ?? '{}')
        .maxVegetarianMeals,
    ).toBe(5);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [MealPlannerService] });
    const restoredService = TestBed.inject(MealPlannerService);

    expect(restoredService.meals.map((meal) => meal.id)).toContain(mealId);
    expect(restoredService.draftPlanMealIds).toEqual(expectedDraft);
    expect(restoredService.weekStartDay).toBe(1);
    expect(restoredService.maxVegetarianMeals).toBe(5);
    expect(restoredService.plans).toEqual(service.plans);
  });

  it('moves the saved draft into This Week when its week begins', () => {
    const upcomingWeekStart = service.nextWeekStart();
    const chosenMealId = service.meals[0].id;
    service.setDraftPlanMeal(0, chosenMealId);

    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(`${upcomingWeekStart}T12:00:00`));
    try {
      expect(service.thisWeekPlan?.weekStart).toBe(upcomingWeekStart);
      expect(service.thisWeekPlan?.mealIds[0]).toBe(chosenMealId);
      expect(service.draftPlanMealIds).toEqual(Array(7).fill(null));
      expect(service.meals[0].timesUsed).toBe(1);
      expect(service.plans.length).toBe(1);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('keeps only the five most recent history plans when the draft becomes This Week', () => {
    const upcomingWeekStart = service.nextWeekStart();
    const upcomingDate = new Date(`${upcomingWeekStart}T12:00:00`);
    const previousPlans = Array.from({ length: 7 }, (_, index) => {
      const weekStart = new Date(upcomingDate);
      weekStart.setDate(weekStart.getDate() - (index + 1) * 7);
      const month = String(weekStart.getMonth() + 1).padStart(2, '0');
      const day = String(weekStart.getDate()).padStart(2, '0');
      return {
        id: `history-plan-${index + 1}`,
        weekStart: `${weekStart.getFullYear()}-${month}-${day}`,
        mealIds: Array(7).fill(null),
        generatedAt: '2026-10-01T12:00:00.000Z',
      };
    });
    service.plans = previousPlans;
    service.setDraftPlanMeal(0, service.meals[0].id);

    jasmine.clock().install();
    jasmine.clock().mockDate(upcomingDate);
    try {
      expect(service.thisWeekPlan?.weekStart).toBe(upcomingWeekStart);
      expect(service.historyPlans.map((plan) => plan.id)).toEqual([
        'history-plan-1',
        'history-plan-2',
        'history-plan-3',
        'history-plan-4',
        'history-plan-5',
      ]);
      expect(service.plans).toHaveSize(6);
      expect(
        JSON.parse(localStorage.getItem('meal-planner-plans') ?? '[]').map(
          (plan: { id: string }) => plan.id,
        ),
      ).toEqual(service.plans.map((plan) => plan.id));
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('saves and edits preparation steps as a numbered list', () => {
    const form: MealFormState = {
      ...service.editMeal(createMeal('prep-meal', false)),
      name: 'Prepared meal',
      category: 'Dinner',
      vegetarian: false,
      servings: 4,
      preparation: 'Chop vegetables\nMarinate overnight',
    };

    service.saveMeal(form, null);

    const meal = service.meals.find((entry) => entry.name === 'Prepared meal');
    expect(meal?.preparation).toEqual([
      'Chop vegetables',
      'Marinate overnight',
    ]);
    expect(meal?.servings).toBe(4);
    expect(meal && service.editMeal(meal).servings).toBe(4);
    expect(meal && service.editMeal(meal).preparation).toBe(
      'Chop vegetables\nMarinate overnight',
    );
  });

  it('keeps commas within ingredient and preparation entries', () => {
    const form: MealFormState = {
      ...service.editMeal(createMeal('comma-meal', false)),
      name: 'Comma meal',
      ingredients: '1 onion, diced\n2 tomatoes',
      preparation: 'Chop the onion, then saute\nAdd the tomatoes',
      steps: 'Mix the sauce, then simmer',
    };

    service.saveMeal(form, null);

    const meal = service.meals.find((entry) => entry.name === 'Comma meal');
    expect(meal?.ingredients).toEqual(['1 onion, diced', '2 tomatoes']);
    expect(meal?.preparation).toEqual([
      'Chop the onion, then saute',
      'Add the tomatoes',
    ]);
    expect(meal?.steps).toEqual(['Mix the sauce, then simmer']);
    expect(meal && service.editMeal(meal).ingredients).toBe(
      '1 onion, diced\n2 tomatoes',
    );
    expect(meal && service.editMeal(meal).preparation).toBe(
      'Chop the onion, then saute\nAdd the tomatoes',
    );
  });

  it('allows the same name only for a leftovers and non-leftovers pair', () => {
    const existingMeal = service.meals[0];
    const duplicateForm: MealFormState = {
      ...service.editMeal(existingMeal),
      name: `  ${existingMeal.name.toUpperCase()}  `,
    };

    expect(service.saveMeal(duplicateForm, null)).toBeFalse();

    const leftoversForm = {
      ...duplicateForm,
      mealType: 'leftovers' as const,
      customTitle: 'Leftover meal',
    };
    expect(service.saveMeal(leftoversForm, null)).toBeTrue();
    expect(service.meals.length).toBe(5);
    expect(
      service.isMealNameTaken(existingMeal.name, 'recipe', existingMeal.id),
    ).toBeFalse();

    const duplicateLeftoversForm = {
      ...leftoversForm,
      id: '',
    };
    expect(service.saveMeal(duplicateLeftoversForm, null)).toBeFalse();
  });

  it('allows a regular meal to share a name with an existing leftovers meal', () => {
    const leftoversMeal = service.meals[0];
    leftoversMeal.mealType = 'leftovers';
    const regularMealForm: MealFormState = {
      ...service.editMeal(leftoversMeal),
      mealType: 'takeaway',
      customTitle: '',
    };

    expect(service.saveMeal(regularMealForm, null)).toBeTrue();
  });

  it('loads older meals without preparation steps', () => {
    const {
      preparation: _preparation,
      servings: _servings,
      ...legacyMeal
    } = createMeal(
      'legacy-meal',
      false,
    );
    localStorage.setItem('meal-planner-meals', JSON.stringify([legacyMeal]));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [MealPlannerService] });
    const freshService = TestBed.inject(MealPlannerService);
    expect(freshService.meals[0].preparation).toEqual([]);
    expect(freshService.meals[0].servings).toBe(2);
  });
});

function createMeal(id: string, vegetarian: boolean): Meal {
  return {
    id,
    name: id,
    category: 'Dinner',
    mealType: 'recipe',
    vegetarian,
    servings: 2,
    ingredients: [],
    steps: [],
    preparation: [],
    createdAt: '',
    updatedAt: '',
    timesUsed: 0,
    averageRating: 0,
    ratingCount: 0,
    starRating: 0,
    notes: '',
    customTitle: null,
  };
}
