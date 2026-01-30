/**
 * Mock Executer Module
 * Simulates SQL generation and execution.
 */

export const executer = {
    /**
     * Generate a Mock SQL Query based on input.
     * @param {string} input 
     * @returns {string} SQL Query
     */
    generateSQL: (input) => {
        const lower = input.toLowerCase();

        if (lower.includes("user") || lower.includes("sign up")) {
            return `SELECT id, email, signup_date, status \nFROM users \nWHERE signup_date >= DATE('now', '-1 day') \nORDER BY signup_date DESC \nLIMIT 50;`;
        }

        if (lower.includes("revenue") || lower.includes("sales")) {
            return `SELECT SUM(amount) as total_revenue, currency, date_trunc('day', created_at) as day \nFROM transactions \nWHERE created_at > NOW() - INTERVAL '7 days' \nGROUP BY 2, 3 \nORDER BY 3 DESC;`;
        }

        // Default
        return `SELECT * \nFROM analytics_events \nWHERE event_type = 'page_view' \n  AND timestamp > NOW() - INTERVAL '1 hour' \nLIMIT 100;`;
    },

    /**
     * Generate Mock Results.
     * @param {string} input 
     * @returns {Array<Object>} List of rows
     */
    execute: async (input) => {
        // Simulate network delay if called directly, but main.js handles visual delays.
        const lower = input.toLowerCase();

        if (lower.includes("user")) {
            return [
                { id: 10234, email: "alex.doe@example.com", signup_date: "2023-10-24 08:30:00", status: "Active" },
                { id: 10235, email: "jane.smith@test.co", signup_date: "2023-10-24 09:15:22", status: "Pending" },
                { id: 10236, email: "robot_x@bot.net", signup_date: "2023-10-24 10:05:01", status: "Banned" },
                { id: 10237, email: "sarah.j@design.studio", signup_date: "2023-10-24 11:20:45", status: "Active" },
            ];
        }

        if (lower.includes("revenue")) {
            return [
                { total_revenue: 12500.50, currency: "USD", day: "2023-10-24" },
                { total_revenue: 9800.00, currency: "USD", day: "2023-10-23" },
                { total_revenue: 11200.25, currency: "USD", day: "2023-10-22" },
            ];
        }

        return [
            { event_id: "evt_998877", event_type: "page_view", page: "/pricing", timestamp: "14:05:00" },
            { event_id: "evt_998878", event_type: "click", element: "signup_btn", timestamp: "14:05:02" },
            { event_id: "evt_998879", event_type: "page_view", page: "/checkout", timestamp: "14:05:05" },
        ];
    }
};
