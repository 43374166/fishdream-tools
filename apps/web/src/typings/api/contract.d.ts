declare namespace Api {
  namespace Contract {
    type Status = 'draft' | 'pending' | 'signed' | 'archived';
    type SourceType = 'manual' | 'ai' | 'import';

    interface Contract {
      id: number;
      userId: number;
      title: string;
      contractType: string;
      status: Status;
      sourceType: SourceType;
      content: string;
      preview: string;
      wordCount: number;
      fileId: number;
      fileName: string;
      fileUrl: string;
      revision: number;
      createdAt: string;
      updatedAt: string;
      reused?: boolean;
    }

    type ContractListItem = Omit<Contract, 'userId' | 'content'>;

    interface SaveRequest {
      title: string;
      contractType: string;
      status: Status;
      content: string;
      revision?: number;
      sourceType?: SourceType;
    }

    interface ImportRequest {
      fileId: number;
      title?: string;
      contractType?: string;
      extractedText?: string;
    }

    interface AIDraftRequest {
      title?: string;
      contractType: string;
      partyA?: string;
      partyB?: string;
      amount?: string;
      term?: string;
      paymentTerms?: string;
      requirements?: string;
      language?: string;
    }

    interface AIDraftResponse {
      title: string;
      content: string;
      highlights: string[];
      disclaimer: string;
      usage: {
        promptTokens: number;
        completionTokens: number;
        model: string;
      };
      cached?: boolean;
    }

    interface Stats {
      total: number;
      draft: number;
      pending: number;
      signed: number;
      archived: number;
    }
  }
}
