package com.gymapp.backend.service;

import com.gymapp.backend.dto.CatalogExerciseDTO;
import com.gymapp.backend.entity.CatalogExercise;
import com.gymapp.backend.repository.CatalogExerciseRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

// ==========================================================================
// BLOCK 1: Service Definition & Dependency Injection
// ==========================================================================
@Service
public class CatalogExerciseService {

    private final CatalogExerciseRepository catalogRepository;

    public CatalogExerciseService(CatalogExerciseRepository catalogRepository) {
        this.catalogRepository = catalogRepository;
    }

    // ==========================================================================
    // BLOCK 2: Fetch & Map Logic
    // ==========================================================================
    @Transactional(readOnly = true)
    public List<CatalogExerciseDTO> getCatalog(String muscleGroup) {
        List<CatalogExercise> exercises;

        if (muscleGroup != null && !muscleGroup.trim().isEmpty()) {
            exercises = catalogRepository.findByMuscleGroupIgnoreCaseOrderByNameAsc(muscleGroup);
        } else {
            exercises = catalogRepository.findAllByOrderByMuscleGroupAscNameAsc();
        }

        return exercises.stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    // ==========================================================================
    // BLOCK 3: Entity to DTO Mapper
    // ==========================================================================
    private CatalogExerciseDTO mapToDTO(CatalogExercise entity) {
        return new CatalogExerciseDTO(
                entity.getId(),
                entity.getName(),
                entity.getMuscleGroup(),
                entity.getEquipment(),
                entity.getDefaultSets(),
                entity.getDefaultReps()
        );
    }
}