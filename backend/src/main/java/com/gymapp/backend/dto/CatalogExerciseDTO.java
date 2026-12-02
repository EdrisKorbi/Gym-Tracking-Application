package com.gymapp.backend.dto;

import java.util.UUID;

// ==========================================================================
// BLOCK 1: DTO Definition
// ==========================================================================
public class CatalogExerciseDTO {

    private UUID id;
    private String name;
    private String muscleGroup;
    private String equipment;
    private Integer defaultSets;
    private Integer defaultReps;

    // ==========================================================================
    // BLOCK 2: Constructors
    // ==========================================================================
    public CatalogExerciseDTO() {}

    public CatalogExerciseDTO(UUID id, String name, String muscleGroup, String equipment, Integer defaultSets, Integer defaultReps) {
        this.id = id;
        this.name = name;
        this.muscleGroup = muscleGroup;
        this.equipment = equipment;
        this.defaultSets = defaultSets;
        this.defaultReps = defaultReps;
    }

    // ==========================================================================
    // BLOCK 3: Getters and Setters
    // ==========================================================================
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getMuscleGroup() { return muscleGroup; }
    public void setMuscleGroup(String muscleGroup) { this.muscleGroup = muscleGroup; }

    public String getEquipment() { return equipment; }
    public void setEquipment(String equipment) { this.equipment = equipment; }

    public Integer getDefaultSets() { return defaultSets; }
    public void setDefaultSets(Integer defaultSets) { this.defaultSets = defaultSets; }

    public Integer getDefaultReps() { return defaultReps; }
    public void setDefaultReps(Integer defaultReps) { this.defaultReps = defaultReps; }
}