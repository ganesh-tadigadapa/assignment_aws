# AWS Architecture Diagram

## System Architecture Overview

```mermaid
graph TB
    %% Users
    User[Student/Faculty] --> LB[Application Load Balancer]
    
    %% Load Balancer
    LB --> ASG[Auto Scaling Group]
    
    %% Auto Scaling Group
    ASG --> EC2_1[EC2 Instance 1]
    ASG --> EC2_2[EC2 Instance 2]
    ASG --> EC2_N[EC2 Instance N]
    
    %% EC2 Instances
    EC2_1 --> RDS[(RDS MySQL)]
    EC2_2 --> RDS
    EC2_N --> RDS
    
    EC2_1 --> S3[S3 Bucket]
    EC2_2 --> S3
    EC2_N --> S3
    
    %% Monitoring
    EC2_1 --> CW[CloudWatch]
    EC2_2 --> CW
    EC2_N --> CW
    RDS --> CW
    ASG --> CW
    
    %% Lambda Function
    S3 --> Lambda[Lambda Function]
    Lambda --> SES[SES Email Service]
    Lambda --> RDS
    
    %% Security
    subgraph "VPC"
        LB
        ASG
        EC2_1
        EC2_2
        EC2_N
        RDS
    end
    
    subgraph "IAM"
        EC2_Role[EC2 Instance Role]
        Lambda_Role[Lambda Execution Role]
    end
    
    EC2_1 -.-> EC2_Role
    EC2_2 -.-> EC2_Role
    EC2_N -.-> EC2_Role
    Lambda -.-> Lambda_Role
    
    classDef aws fill:#FF9900,stroke:#FF6600,color:#white
    classDef database fill:#1E88E5,stroke:#1565C0,color:#white
    classDef storage fill:#4CAF50,stroke:#388E3C,color:#white
    classDef compute fill:#9C27B0,stroke:#7B1FA2,color:#white
    classDef security fill:#F44336,stroke:#D32F2F,color:#white
    
    class LB,ASG,EC2_1,EC2_2,EC2_N compute
    class RDS database
    class S3 storage
    class CW,IAM,EC2_Role,Lambda_Role security
    class Lambda compute
    class SES security
```

## Network Architecture

```mermaid
graph TB
    subgraph "Internet"
        Internet[Internet Gateway]
    end
    
    subgraph "VPC 10.0.0.0/16"
        subgraph "Public Subnet 10.0.1.0/24"
            LB[Application Load Balancer]
            NAT[NAT Gateway]
        end
        
        subgraph "Public Subnet 10.0.2.0/24"
            LB2[Application Load Balancer]
            NAT2[NAT Gateway]
        end
        
        subgraph "Private Subnet 10.0.3.0/24"
            EC2_1[EC2 Instance 1]
            RDS_1[RDS Primary]
        end
        
        subgraph "Private Subnet 10.0.4.0/24"
            EC2_2[EC2 Instance 2]
            RDS_2[RDS Replica]
        end
    end
    
    Internet --> LB
    Internet --> LB2
    
    LB --> EC2_1
    LB2 --> EC2_2
    
    EC2_1 --> RDS_1
    EC2_2 --> RDS_1
    EC2_1 --> RDS_2
    EC2_2 --> RDS_2
    
    NAT --> Internet
    NAT2 --> Internet
    
    classDef public fill:#E3F2FD,stroke:#1976D2
    classDef private fill:#F3E5F5,stroke:#7B1FA2
    classDef vpc fill:#FFF3E0,stroke:#F57C00
    
    class LB,LB2,NAT,NAT2 public
    class EC2_1,EC2_2,RDS_1,RDS_2 private
```

## Data Flow

```mermaid
sequenceDiagram
    participant User
    participant LB as Load Balancer
    participant EC2 as EC2 Instance
    participant RDS as RDS Database
    participant S3 as S3 Bucket
    participant Lambda as Lambda Function
    participant SES as SES Service
    
    %% Login Flow
    User->>LB: POST /login
    LB->>EC2: Forward request
    EC2->>RDS: Query user credentials
    RDS-->>EC2: Return user data
    EC2-->>LB: JWT token + user info
    LB-->>User: Authentication response
    
    %% Upload Flow
    User->>LB: POST /upload (with file)
    LB->>EC2: Forward request
    EC2->>S3: Upload file
    S3-->>EC2: File URL
    EC2->>RDS: Store submission record
    RDS-->>EC2: Confirmation
    EC2-->>LB: Upload response
    LB-->>User: Success message
    
    %% S3 Event Trigger
    S3->>Lambda: ObjectCreated event
    Lambda->>RDS: Query submission details
    RDS-->>Lambda: Student info
    Lambda->>SES: Send notification email
    SES-->>Lambda: Email sent confirmation
    
    %% Faculty Dashboard
    User->>LB: GET /faculty/submissions
    LB->>EC2: Forward request
    EC2->>RDS: Query all submissions
    RDS-->>EC2: Submissions data
    EC2-->>LB: JSON response
    LB-->>User: Submissions list
```

## Security Architecture

```mermaid
graph TB
    subgraph "Security Layers"
        subgraph "Network Security"
            VPC[VPC with Private Subnets]
            SG[Security Groups]
            NACL[Network ACLs]
        end
        
        subgraph "Identity & Access Management"
            IAM[IAM Roles & Policies]
            JWT[JWT Authentication]
            CORS[CORS Configuration]
        end
        
        subgraph "Data Protection"
            Enc[Encryption at Rest]
            TLS[TLS in Transit]
            Backup[Automated Backups]
        end
        
        subgraph "Monitoring & Logging"
            CW[CloudWatch Logs]
            Alarms[CloudWatch Alarms]
            Trails[AWS CloudTrail]
        end
    end
    
    subgraph "Resources"
        EC2[EC2 Instances]
        RDS[RDS Database]
        S3[S3 Bucket]
        LB[Load Balancer]
    end
    
    VPC --> EC2
    VPC --> RDS
    SG --> EC2
    SG --> RDS
    SG --> LB
    
    IAM --> EC2
    IAM --> Lambda
    JWT --> EC2
    
    Enc --> RDS
    Enc --> S3
    TLS --> LB
    
    CW --> EC2
    CW --> RDS
    Alarms --> ASG
    Trails --> All
    
    classDef security fill:#FFEBEE,stroke:#F44336
    classDef resource fill:#E8F5E8,stroke:#4CAF50
    
    class VPC,SG,NACL,IAM,JWT,CORS,Enc,TLS,Backup,CW,Alarms,Trails security
    class EC2,RDS,S3,LB,Lambda,ASG,All resource
```

## Cost Optimization Strategy

```mermaid
graph TB
    subgraph "Compute Optimization"
        ASG[Auto Scaling Group]
        T3[t3.micro Instances]
        Schedule[Scheduled Scaling]
    end
    
    subgraph "Storage Optimization"
        S3_Lifecycle[S3 Lifecycle Policies]
        RDS_Backup[RDS Backup Retention]
        Glacier[Glacier Archival]
    end
    
    subgraph "Network Optimization"
        CloudFront[CloudFront CDN]
        Compression[GZIP Compression]
        Caching[Browser Caching]
    end
    
    subgraph "Monitoring"
        Budgets[AWS Budgets]
        CostExplorer[Cost Explorer]
        TrustedAdvisor[Trusted Advisor]
    end
    
    ASG --> T3
    T3 --> Schedule
    
    S3_Lifecycle --> Glacier
    RDS_Backup --> Glacier
    
    CloudFront --> Compression
    Compression --> Caching
    
    Budgets --> CostExplorer
    CostExplorer --> TrustedAdvisor
    
    classDef optimization fill:#FFF8E1,stroke:#FFA000
    
    class ASG,T3,Schedule,S3_Lifecycle,RDS_Backup,Glacier,CloudFront,Compression,Caching,Budgets,CostExplorer,TrustedAdvisor optimization
```

## High Availability & Disaster Recovery

```mermaid
graph TB
    subgraph "High Availability"
        subgraph "Multi-AZ Deployment"
            AZ1[Availability Zone 1]
            AZ2[Availability Zone 2]
            AZ3[Availability Zone 3]
        end
        
        subgraph "Load Distribution"
            ALB[Application Load Balancer]
            TG[Target Groups]
            HC[Health Checks]
        end
        
        subgraph "Database Redundancy"
            Primary[RDS Primary]
            Replica[RDS Read Replica]
            Failover[Automatic Failover]
        end
    end
    
    subgraph "Disaster Recovery"
        subgraph "Backup Strategy"
            Snapshots[RDS Snapshots]
            S3_Backup[S3 Cross-Region Replication]
            PITR[Point-in-Time Recovery]
        end
        
        subgraph "Recovery Planning"
            RTO[RTO < 1 hour]
            RPO[RPO < 15 minutes]
            DRP[Disaster Recovery Plan]
        end
    end
    
    ALB --> AZ1
    ALB --> AZ2
    ALB --> AZ3
    
    AZ1 --> Primary
    AZ2 --> Replica
    AZ3 --> Failover
    
    Primary --> Snapshots
    Replica --> S3_Backup
    Snapshots --> PITR
    
    PITR --> RTO
    S3_Backup --> RPO
    RTO --> DRP
    RPO --> DRP
    
    classDef ha fill:#E1F5FE,stroke:#0288D1
    classDef dr fill:#F1F8E9,stroke:#689F38
    
    class AZ1,AZ2,AZ3,ALB,TG,HC,Primary,Replica,Failover ha
    class Snapshots,S3_Backup,PITR,RTO,RPO,DRP dr
```
