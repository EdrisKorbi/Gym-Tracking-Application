package com.gymapp.backend.repository;

import com.gymapp.backend.entity.CatalogExercise;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

// ==========================================================================
// BLOCK 1: Interface Definition
// ==========================================================================
@Repository
public interface CatalogExerciseRepository extends JpaRepository<CatalogExercise, UUID> {

    // ==========================================================================
    // BLOCK 2: Custom Query Methods
    // ==========================================================================

    // Fetches the entire catalog, sorted first by Muscle Group, then alphabetically by Name
    List<CatalogExercise> findAllByOrderByMuscleGroupAscNameAsc();

    // Fetches exercises for a specific muscle group, ignoring case, sorted alphabetically by Name
    List<CatalogExercise> findByMuscleGroupIgnoreCaseOrderByNameAsc(String muscleGroup);
}