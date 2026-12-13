// Maps to com.gymapp.backend.dto.RoutineExerciseResponseDTO
export interface RoutineExerciseResponse {
    id: string;
    name: string;
    targetSets: number;
    targetReps: number;
    exerciseOrder: number;
}

// Maps to com.gymapp.backend.dto.RoutineResponseDTO
export interface RoutineResponse {
    id: string;
    name: string;
    dayNumber: number;
    routineExercises: RoutineExerciseResponse[];
}

// Maps to com.gymapp.backend.dto.ProgramPhaseResponseDTO
export interface ProgramPhaseResponse {
    id: string;
    name: string;
    phaseOrder: number;
    routines: RoutineResponse[];
}

// Maps to com.gymapp.backend.dto.ProgramResponseDTO
export interface ProgramResponse {
    id: string;
    name: string;
    description: string | null;
    isTemplate: boolean;
    phases: ProgramPhaseResponse[];
}

// Maps to java.time.DayOfWeek as serialized by Jackson
export type DayOfWeekName =
    | 'MONDAY'
    | 'TUESDAY'
    | 'WEDNESDAY'
    | 'THURSDAY'
    | 'FRIDAY'
    | 'SATURDAY'
    | 'SUNDAY';

// Maps to com.gymapp.backend.dto.WorkoutGenerationRequestDTO
export interface WorkoutGenerationRequest {
    startDate: string; // LocalDate -> YYYY-MM-DD
    preferredDays: DayOfWeekName[];
}

// ==========================================================================
// Write contracts (create/update). Omit id for new nested nodes so the
// backend diff/merge engine inserts instead of updating in place.
// ==========================================================================

// Maps to com.gymapp.backend.dto.RoutineExerciseRequestDTO
export interface RoutineExerciseRequest {
    id?: string;
    name: string;
    targetSets: number;
    targetReps: number;
    exerciseOrder: number;
}

// Maps to com.gymapp.backend.dto.RoutineRequestDTO
export interface RoutineRequest {
    id?: string;
    name: string;
    dayNumber: number;
    routineExercises: RoutineExerciseRequest[];
}

// Maps to com.gymapp.backend.dto.ProgramPhaseRequestDTO
export interface ProgramPhaseRequest {
    id?: string;
    name: string;
    phaseOrder: number;
    routines: RoutineRequest[];
}

// Maps to com.gymapp.backend.dto.ProgramRequestDTO
export interface ProgramRequest {
    name: string;
    description: string | null;
    isTemplate: boolean;
    phases: ProgramPhaseRequest[];
}
