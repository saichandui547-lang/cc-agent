/**
 * Mock Planner Module
 * Simulates analyzing a user request and breaking it down into steps.
 */

export const planner = {
    /**
     * Analyze the user request and generate a plan.
     * @param {string} input - User natural language query
     * @returns {Array<string>} - List of planning steps
     */
    plan: (input) => {
        const steps = [
            "Analyze user intent and entity extraction",
            "Identify target database tables",
            "Check for necessary filters and time ranges",
            "Formulate SQL query structure",
            "Validate against schema constraints"
        ];

        // Add dynamic steps based on input
        const lowerInput = input.toLowerCase();

        if (lowerInput.includes("user") || lowerInput.includes("customer")) {
            steps.splice(2, 0, "Resolve 'user' entity dependencies (Profiles, Auth logs)");
        }

        if (lowerInput.includes("revenue") || lowerInput.includes("sales")) {
            steps.splice(2, 0, "Locate financial records and transaction tables");
            steps.push("Apply currency formatting to results");
        }

        if (lowerInput.includes("yesterday") || lowerInput.includes("last week")) {
            steps.splice(3, 0, "Calculate date range for temporal filtering");
        }

        return steps;
    }
};
