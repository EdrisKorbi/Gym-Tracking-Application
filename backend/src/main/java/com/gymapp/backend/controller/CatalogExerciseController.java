package com.gymapp.backend.controller;

import com.gymapp.backend.dto.ApiResponse;
import com.gymapp.backend.dto.CatalogExerciseDTO;
import com.gymapp.backend.service.CatalogExerciseService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

// ==========================================================================
// BLOCK 1: REST Controller Definition & Dependency Injection
// ==========================================================================
@RestController
@RequestMapping("/api/v1/exercises/catalog")
public class CatalogExerciseController {

    // Now securely decoupled: Injecting the Service, NOT the Repository
    private final CatalogExerciseService catalogService;

    public CatalogExerciseController(CatalogExerciseService catalogService) {
        this.catalogService = catalogService;
    }

    // ==========================================================================
    // BLOCK 2: GET Endpoint
    // ==========================================================================
    @GetMapping
    public ResponseEntity<ApiResponse<List<CatalogExerciseDTO>>> getCatalog(
            @RequestParam(required = false) String muscleGroup) {

        // The Service handles the business logic and returns safe DTOs
        List<CatalogExerciseDTO> exercises = catalogService.getCatalog(muscleGroup);

        return ResponseEntity.ok(
                ApiResponse.success("Exercise catalog retrieved successfully", exercises)
        );
    }
}