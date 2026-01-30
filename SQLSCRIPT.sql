/* =========================================================
   1. DEPT TABLE
   ========================================================= */

CREATE TABLE DEPT (
    DEPTNO INTEGER NOT NULL,
    DNAME  VARCHAR(100),
    LOC    VARCHAR(100),
    CONSTRAINT PK_DEPT PRIMARY KEY (DEPTNO)
);


/* =========================================================
   2. EMP TABLE
   ========================================================= */

CREATE TABLE EMP (
    EMPNO    INTEGER NOT NULL,
    ENAME    VARCHAR(100),
    JOB      VARCHAR(100),
    MGR      INTEGER,
    HIREDATE DATE,
    SAL      DECIMAL(18,2),
    COMM     DECIMAL(18,2),
    DEPTNO   INTEGER,
    CONSTRAINT PK_EMP PRIMARY KEY (EMPNO),
    CONSTRAINT FK_EMP_DEPT FOREIGN KEY (DEPTNO) REFERENCES DEPT(DEPTNO),
    CONSTRAINT FK_EMP_MGR  FOREIGN KEY (MGR) REFERENCES EMP(EMPNO)
);


/* =========================================================
   3. VECTOR STORE TABLE (TEXT + METADATA)
   ========================================================= */

CREATE TABLE VECTOR_STORE (
    CHUNK_ID     VARCHAR(100) NOT NULL,
    ENTITY_TYPE   VARCHAR(50),
    TABLE_NAME   VARCHAR(50),
    COLUMN_NAME  VARCHAR(50),
    CHUNK_TEXT   VARCHAR(2000),
    -- EMBEDDING VECTOR COLUMN ADDED LATER (MODEL DEPENDENT)
    CONSTRAINT PK_VECTOR_STORE PRIMARY KEY (CHUNK_ID)
);


/* =========================================================
   4. INSERT RAG CHUNKS � DEPT TABLE
   ========================================================= */

INSERT INTO VECTOR_STORE VALUES
(
    'DEPT_DEPTNO',
    'COLUMN',
    'DEPT',
    'DEPTNO',
    'Department number is the primary key of the DEPT table. It uniquely identifies each department. This column is not nullable and is used to join with the EMP table.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'DEPT_DNAME',
    'COLUMN',
    'DEPT',
    'DNAME',
    'Department name stores the descriptive name of the department. This column is optional and can be null. It is commonly used for filtering and grouping in reports.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'DEPT_LOC',
    'COLUMN',
    'DEPT',
    'LOC',
    'Location stores the city or geographical location of the department. This column is optional and may contain null values. It is used for location-based analysis and reporting.'
);


/* =========================================================
   5. INSERT RAG CHUNKS � EMP TABLE
   ========================================================= */

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_EMPNO',
    'COLUMN',
    'EMP',
    'EMPNO',
    'Employee number is the primary key of the EMP table. It uniquely identifies each employee. This column is not nullable and is used in joins and hierarchy relationships.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_ENAME',
    'COLUMN',
    'EMP',
    'ENAME',
    'Employee name stores the name of the employee. This column is optional and can contain null values. It is used for display and employee lookup queries.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_JOB',
    'COLUMN',
    'EMP',
    'JOB',
    'Job represents the role or designation of the employee. This column is optional and is commonly used to filter employees by role.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_MGR',
    'COLUMN',
    'EMP',
    'MGR',
    'Manager column stores the employee number of the reporting manager. It creates a self-referencing relationship within the EMP table. A null value indicates a top-level employee.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_HIREDATE',
    'COLUMN',
    'EMP',
    'HIREDATE',
    'Hire date stores the date when the employee joined the organization. This column is optional and is used for tenure and time-based analysis.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_SAL',
    'COLUMN',
    'EMP',
    'SAL',
    'Salary stores the fixed compensation amount of the employee. This column may be null and is used in payroll reconciliation and general ledger validation.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_COMM',
    'COLUMN',
    'EMP',
    'COMM',
    'Commission stores variable compensation for employees, mainly sales roles. This column is nullable. A null value indicates no commission applicable.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'EMP_DEPTNO',
    'COLUMN',
    'EMP',
    'DEPTNO',
    'Department number links the employee to a department. This column is a foreign key referencing DEPT.DEPTNO and is used for department-level aggregation.'
);


/* =========================================================
   6. INSERT RAG CHUNKS � RELATIONSHIPS
   ========================================================= */

INSERT INTO VECTOR_STORE VALUES
(
    'REL_EMP_DEPT',
    'RELATIONSHIP',
    'EMP-DEPT',
    'DEPTNO',
    'EMP table is related to DEPT table using the DEPTNO column. This relationship enables department-level reporting and reconciliation. One department can have multiple employees.'
);

INSERT INTO VECTOR_STORE VALUES
(
    'REL_EMP_MGR',
    'RELATIONSHIP',
    'EMP',
    'MGR',
    'EMP table has a self-referencing relationship using the MGR column. It represents employee-to-manager hierarchy and is used for reporting and approval chain analysis.'
);



ALTER TABLE VECTOR_STORE
ADD OPENAI_CHUNK VARCHAR(8000);




ALTER TABLE VECTOR_STORE
ADD EMBEDDING NVARCHAR(MAX);


CREATE TABLE UserRequest (
    RequestID   INT IDENTITY(1,1) PRIMARY KEY,
    UserQuery   NVARCHAR(2000) NOT NULL,
    StepsJson   NVARCHAR(MAX) NOT NULL,
    CreatedAt   DATETIME2 DEFAULT SYSDATETIME()
);


CREATE TABLE Executer (
    ExecuterID           INT IDENTITY(1,1) PRIMARY KEY,
    RequestID     INT NOT NULL,
    step_id     INT NOT NULL,
    Type          NVARCHAR(100) NOT NULL,
    Description          NVARCHAR(max) NOT NULL,
    TypeExecuter  NVARCHAR(100) NOT NULL,
    Response      NVARCHAR(MAX),
    CreatedAt     DATETIME2 DEFAULT SYSDATETIME()
 
)

GO
 

 
  CREATE OR ALTER PROCEDURE dbo.LoadExecuter (@RequestID INT)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        ur.RequestID,
        ur.UserQuery,
        s.step_id,
        s.type,
        s.description
    INTO #1
    FROM (
        SELECT T1.*
        FROM UserRequest T1
        LEFT JOIN Executer T2 ON T1.RequestID = T2.RequestID
        WHERE T2.RequestID IS NULL
          AND T1.RequestID = @RequestID
    ) ur
    CROSS APPLY OPENJSON(ur.StepsJson, '$.steps')
    WITH (
        step_id     INT           '$.step_id',
        type        NVARCHAR(100) '$.type',
        description NVARCHAR(1000) '$.description'
    ) s;

    INSERT INTO Executer
    (
        RequestID,
        step_id,
        Type,
        Description,
        TypeExecuter
    )
    SELECT
        RequestID,
        step_id,
        Type,
        Description,
        CASE
            WHEN Type = 'GENERATE_QUERY' THEN 'LLM'
            WHEN Type = 'Execute_QUERY'  THEN 'TOOL'
            ELSE 'NA'
        END
    FROM #1;

    SELECT ExecuterID, RequestID, step_id, Description
    FROM Executer
    WHERE RequestID = @RequestID;

    DROP TABLE #1;
END
