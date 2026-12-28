import firestore from "@react-native-firebase/firestore";

/** The spies behind `__mocks__/@react-native-firebase/firestore.js`. */
interface FirestoreSpies {
  _mockUpdate: jest.Mock;
  _mockBatchSet: jest.Mock;
  _mockBatchUpdate: jest.Mock;
  _mockBatchDelete: jest.Mock;
  _mockBatchCommit: jest.Mock;
  _mockTransactionGet: jest.Mock;
  _mockTransactionSet: jest.Mock;
  _mockTransactionUpdate: jest.Mock;
  _mockTransactionDelete: jest.Mock;
}

const spies = firestore as unknown as FirestoreSpies;

export const mockFirestore = {
  update: spies._mockUpdate,
  batchSet: spies._mockBatchSet,
  batchUpdate: spies._mockBatchUpdate,
  batchDelete: spies._mockBatchDelete,
  batchCommit: spies._mockBatchCommit,
  transactionGet: spies._mockTransactionGet,
  transactionSet: spies._mockTransactionSet,
  transactionUpdate: spies._mockTransactionUpdate,
  transactionDelete: spies._mockTransactionDelete,
};

/** An error as Firestore reports it, with its code. */
export const firestoreError = (code: string): Error & { code: string } =>
  Object.assign(new Error(`[firestore/${code}]`), {
    code: `firestore/${code}`,
  });
