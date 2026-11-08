// ==========================================================================
// BLOCK 1: Imports & Component Decorator
// ==========================================================================
import { Component, input } from '@angular/core';
import { IconComponent, IconName } from '../icon/icon.component';

@Component({
  selector: 'app-neu-stat-card',
  standalone: true,
  imports: [IconComponent],
  // ==========================================================================
  // BLOCK 2: Template (Renders <app-icon> Instead of Raw String Text)
  // ==========================================================================
  template: `
    <div class="kpi-card neu-raised" [class.highlighted]="highlighted()">
      <div class="kpi-header">
        <span class="kpi-icon neu-inset">
          <app-icon [name]="icon()" [size]="16" [strokeWidth]="2.2" />
        </span>
        <span class="kpi-title">{{ title() }}</span>
      </div>

      <div class="kpi-value">{{ value() }}</div>

      <div class="kpi-footer">
        <span class="kpi-trend" [class.positive]="isPositive()" [class.negative]="!isPositive()">
          <svg class="trend-arrow" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            @if (isPositive()) {
              <polyline points="3 9 9 3"></polyline>
              <polyline points="4 3 9 3 9 8"></polyline>
            } @else {
              <polyline points="3 3 9 9"></polyline>
              <polyline points="4 9 9 9 9 4"></polyline>
            }
          </svg>
          <span>{{ trend() }}</span>
        </span>

        <svg class="sparkline" viewBox="0 0 80 28" fill="none">
          <path 
            [attr.d]="sparklinePath()" 
            [attr.stroke]="isPositive() ? 'var(--accent-color)' : 'var(--status-overdue)'" 
            stroke-width="2.5" 
            stroke-linecap="round"
            stroke-linejoin="round" 
          />
        </svg>
      </div>
    </div>
  `,
  // ==========================================================================
  // BLOCK 3: Theme-Aware Styles (Zero Hardcoded Green in Dark Mode)
  // ==========================================================================
  styles: [`
    .kpi-card {
      padding: 1.15rem 1.25rem;
      border-radius: 18px;
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      border: 1px solid var(--edge-border);
      transition: transform 0.2s ease, border-color 0.2s ease;

      &:hover {
        transform: translateY(-2px);
      }
    }
    .kpi-header {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }
    .kpi-icon {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--accent-color);
      flex-shrink: 0;
    }
    .kpi-title {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-muted);
    }
    .kpi-value {
      font-size: 1.45rem;
      font-weight: 800;
      color: var(--text-main);
      letter-spacing: -0.5px;
    }
    .kpi-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 0.2rem;
    }
    .kpi-trend {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      font-size: 0.75rem;
      font-weight: 700;
      &.positive { color: var(--status-completed); }
      &.negative { color: var(--status-overdue); }

      .trend-arrow {
        width: 12px;
        height: 12px;
      }
    }
    .sparkline {
      width: 68px;
      height: 24px;
      overflow: visible;
    }
  `]
})
// ==========================================================================
// BLOCK 4: Strongly-Typed Signal Inputs
// ==========================================================================
export class NeuStatCardComponent {
  icon = input.required<IconName>();
  title = input.required<string>();
  value = input.required<string>();
  trend = input.required<string>();
  isPositive = input<boolean>(true);
  highlighted = input<boolean>(false);
  sparklinePath = input<string>('M2 20 L15 12 L28 18 L42 6 L56 14 L70 4 L78 10');
}