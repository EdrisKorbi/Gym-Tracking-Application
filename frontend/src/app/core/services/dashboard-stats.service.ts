import { Injectable } from '@angular/core';
import { WorkoutResponse } from '../models/workout.model';
import { KpiCard } from '../models/kpi-card.model';

@Injectable({
    providedIn: 'root'
})
export class DashboardStatsService {

    // ==========================================================================
    // BLOCK 1: KPI Calculation & Vector Icon Assignment
    // ==========================================================================
    public calculateKpis(workouts: WorkoutResponse[]): KpiCard[] {
        if (!workouts || workouts.length === 0) {
            return this.getEmptyKpis();
        }

        let totalSets = 0;
        let totalReps = 0;
        let completedWorkouts = 0;

        let minTime = new Date().getTime();
        let maxTime = new Date().getTime();

        if (workouts.length > 0) {
            minTime = Math.min(...workouts.map(w => new Date(w.date).getTime()));
            maxTime = Math.max(...workouts.map(w => new Date(w.date).getTime()));
        }

        const setsTrend: number[] = [];
        const repsTrend: number[] = [];

        const chronologicalWorkouts = [...workouts].reverse();

        chronologicalWorkouts.forEach(workout => {
            if (workout.status === 'COMPLETED') {
                completedWorkouts++;
            }

            let workoutSets = 0;
            let workoutReps = 0;

            workout.exercises?.forEach(ex => {
                totalSets += ex.sets;
                totalReps += (ex.sets * ex.reps);

                workoutSets += ex.sets;
                workoutReps += (ex.sets * ex.reps);
            });

            setsTrend.push(workoutSets);
            repsTrend.push(workoutReps);
        });

        const avgSetsPerSession = completedWorkouts > 0 ? Math.round(totalSets / completedWorkouts) : 0;
        const avgRepsPerSession = completedWorkouts > 0 ? Math.round(totalReps / completedWorkouts) : 0;
        const completionRate = Math.round((completedWorkouts / workouts.length) * 100);

        const daysSpan = Math.max(1, (maxTime - minTime) / (1000 * 60 * 60 * 24));
        const weeksSpan = Math.max(1, daysSpan / 7);
        const weeklySets = Math.round(totalSets / weeksSpan);

        const workoutCountTrend = chronologicalWorkouts.map((_, index) => index + 1);

        return [
            {
                icon: 'bar-chart',
                title: 'Avg Sets / Session',
                value: `${avgSetsPerSession}`,
                trend: '--',
                isPositive: true,
                highlighted: true,
                sparkline: this.generateSparkline(setsTrend)
            },
            {
                icon: 'barbell',
                title: 'Total Workouts',
                value: `${workouts.length}`,
                trend: '--',
                isPositive: true,
                highlighted: false,
                sparkline: this.generateSparkline(workoutCountTrend)
            },
            {
                icon: 'planned',
                title: 'Weekly Sets (Avg)',
                value: `${weeklySets}`,
                trend: '--',
                isPositive: true,
                highlighted: false,
                sparkline: this.generateSparkline(setsTrend)
            },
            {
                icon: 'analytics',
                title: 'Avg Reps / Session',
                value: `${avgRepsPerSession.toLocaleString()}`,
                trend: '--',
                isPositive: true,
                highlighted: false,
                sparkline: this.generateSparkline(repsTrend)
            },
            {
                icon: 'target',
                title: 'Completion Rate',
                value: `${completionRate}%`,
                trend: '--',
                isPositive: true,
                highlighted: false,
                sparkline: this.generateSparkline(setsTrend)
            }
        ];
    }

    // ==========================================================================
    // BLOCK 2: SVG Sparkline Generator & Empty State Fallbacks
    // ==========================================================================
    private generateSparkline(data: number[]): string {
        if (!data || data.length === 0) return '';
        if (data.length === 1) return `M 2 13 L 78 13`;

        const maxVal = Math.max(...data);
        const minVal = Math.min(...data);
        const range = maxVal - minVal;

        const startX = 2;
        const endX = 78;
        const width = endX - startX;
        const stepX = width / (data.length - 1);

        const minY = 4;
        const maxY = 22;
        const height = maxY - minY;

        let path = '';

        data.forEach((val, index) => {
            const currentX = Math.round(startX + (index * stepX));

            let currentY = maxY;
            if (range !== 0) {
                const percent = (val - minVal) / range;
                currentY = Math.round(maxY - (percent * height));
            }

            if (index === 0) {
                path += `M ${currentX} ${currentY}`;
            } else {
                path += ` L ${currentX} ${currentY}`;
            }
        });

        return path;
    }

    private getEmptyKpis(): KpiCard[] {
        return [
            { icon: 'bar-chart', title: 'Avg Sets / Session', value: '0', trend: '-', isPositive: true, highlighted: true, sparkline: '' },
            { icon: 'barbell', title: 'Total Workouts', value: '0', trend: '-', isPositive: true, highlighted: false, sparkline: '' },
            { icon: 'planned', title: 'Weekly Sets (Avg)', value: '0', trend: '-', isPositive: true, highlighted: false, sparkline: '' },
            { icon: 'analytics', title: 'Avg Reps / Session', value: '0', trend: '-', isPositive: true, highlighted: false, sparkline: '' },
            { icon: 'target', title: 'Completion Rate', value: '0%', trend: '-', isPositive: true, highlighted: false, sparkline: '' }
        ];
    }
}