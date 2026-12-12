import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';

import { MealPlannerService } from '../../meal-planner.service';

@Component({
  selector: 'app-history-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './history-page.component.html',
  styleUrl: './history-page.component.scss',
})
export class HistoryPageComponent {
  readonly mealPlanner = inject(MealPlannerService);

  getWeekdayLabel(weekStart: string, dayIndex: number): string {
    const weekday = new Date(`${weekStart}T00:00:00`).getDay();
    return this.mealPlanner.WEEKDAY_OPTIONS[(weekday + dayIndex) % 7].label.slice(
      0,
      3,
    );
  }
}
