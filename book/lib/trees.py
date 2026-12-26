# trees.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""결정 트리, 랜덤 포레스트 추론 (32장). emlearn이 저장한 CSV 모델 파일을 읽는다.

load(path)            : 모델을 읽는다. emlearn_trees 모듈이 있으면 그것을, 없으면 이 파일의 Model을 쓴다
capacity(path)        : 모델의 트리, 결정 노드, 잎 개수 (emlearn_trees.new()에 넘긴다)
Model.predict(x, out) : x(array 'h', 정수 특징) → out(array 'f', 클래스별 득표율)

emlearn_trees와 같은 규칙으로 계산한다: 임계값은 정수로 자르고, x < 임계값이면 왼쪽으로 간다.
"""
from array import array


def capacity(path):
    trees = nodes = leaves = 0
    with open(path) as f:
        for line in f:
            kind = line.split(",", 1)[0]
            if kind == "r":
                trees += 1
            elif kind == "n":
                nodes += 1
            elif kind == "l":
                leaves += 1
    return trees, nodes, leaves


class Model:
    """emlearn_trees가 없을 때 쓰는 파이썬 구현."""

    def __init__(self, path):
        self.roots = []
        feat, th, left, right, leaf = [], [], [], [], []
        self.n_classes = 0
        with open(path) as f:
            for line in f:
                t = line.strip().split(",")
                if t[0] == "n":             # 결정 노드: 특징 번호, 임계값, 왼쪽, 오른쪽
                    feat.append(int(t[1]))
                    th.append(int(float(t[2])))
                    left.append(int(t[3]))
                    right.append(int(t[4]))
                elif t[0] == "l":           # 잎: 클래스 번호
                    leaf.append(int(t[1]))
                elif t[0] == "r":           # 트리의 뿌리 노드
                    self.roots.append(int(t[1]))
                elif t[0] == "c":
                    self.n_classes = int(t[1])
        self.feat = array("B", feat)
        self.th = array("h", th)
        self.left = array("h", left)
        self.right = array("h", right)
        self.leaf = array("B", leaf)

    def outputs(self):
        return self.n_classes

    def predict(self, x, out):
        for c in range(len(out)):
            out[c] = 0.0
        feat, th, left, right = self.feat, self.th, self.left, self.right
        for root in self.roots:
            i = root
            while i >= 0:                   # 잎(음수)에 닿을 때까지 내려간다
                child = left[i] if x[feat[i]] < th[i] else right[i]
                i = i + child if child >= 0 else child
            out[self.leaf[-i - 1]] += 1.0   # 트리 하나가 한 표
        n = len(self.roots)
        for c in range(len(out)):
            out[c] /= n


def load(path, native=True):
    if native:
        try:
            import emlearn_trees
        except ImportError:
            emlearn_trees = None
        if emlearn_trees:
            model = emlearn_trees.new(*capacity(path))
            with open(path) as f:
                emlearn_trees.load_model(model, f)
            return model
    return Model(path)
